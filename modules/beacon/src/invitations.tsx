import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { List, ListItem, Section } from "@luminyra/console/section";
import { SecretDialog } from "@luminyra/console/secret-dialog";
import { Button } from "@luminyra/console/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@luminyra/console/ui/dialog";
import { Input } from "@luminyra/console/ui/input";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { type Invitation, type IssuedBatch, type Redemption, timestamp } from "./api";
import { Pager, useCursor, useSearchTerm } from "./resources";
import { Field, MomentField, useText, useWorkspace } from "./shared";

const conflicted = (error: Error | null) => (error as { status?: number } | null)?.status === 409;
const when = (s: string) => new Date(s).toLocaleString();

function Status({ value }: { value: Invitation["status"] | Redemption["status"] }) {
  const t = useText();
  const labels = {
    active: t("可用", "Active"), exhausted: t("已用尽", "Exhausted"), revoked: t("已撤销", "Revoked"),
    expired: t("已过期", "Expired"), reserved: t("已预留", "Reserved"), released: t("已释放", "Released"), confirmed: t("已核销", "Confirmed"),
  };
  return <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">{labels[value] ?? value}</span>;
}

function Issue({ enabled }: { enabled: boolean }) {
  const t = useText();
  const { api, scope } = useWorkspace();
  const [batch, setBatch] = useState<IssuedBatch>();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const issue = useMutation({
    retry: false,
    mutationFn: async (data: FormData) => {
      const inviterId = String(data.get("inviterId") ?? "").trim();
      const expiresAt = timestamp(String(data.get("expiresAt") ?? ""));
      if (expiresAt && Date.parse(expiresAt) <= Date.now()) throw new Error(t("请选择将来的到期时间。", "Choose an expiry in the future."));
      if (expiresAt && Date.parse(expiresAt) - Date.now() > 90 * 86400000) throw new Error(t("有效期最长为 90 天。", "Codes can last up to 90 days."));
      if (new TextEncoder().encode(inviterId).length > 256) throw new Error(t("邀请人标识不能超过 256 字节。", "Inviter ID cannot exceed 256 bytes."));
      // Never return plaintext codes to the mutation cache.
      setBatch(await api.issue(scope, {
        count: Number(data.get("count")), maxUses: Number(data.get("maxUses")),
        inviterId: inviterId || undefined, expiresAt: expiresAt || undefined,
      }, key));
      setKey(crypto.randomUUID());
    },
    // Codes of an earlier try are in use, so that the next one is a new batch.
    onError: (error) => conflicted(error) && setKey(crypto.randomUUID()),
  }, api.client);
  return (
    <Section title={t("批量发放", "Issue codes")} description={t("在身份服务的登录设置中开启仅限邀请注册。发放邀请码不会更改注册模式。", "Choose invite-only sign-up in Ward’s sign-in settings. Issuing codes leaves the sign-up policy unchanged.")}>
      <form className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => {
        event.preventDefault();
        if (enabled && !issue.isPending && !batch) issue.mutate(new FormData(event.currentTarget));
      }}>
        <Field label={t("数量", "Quantity")}><Input type="number" name="count" min={1} max={100} defaultValue={1} required /></Field>
        <Field label={t("每码可用次数", "Uses per code")}><Input type="number" name="maxUses" min={1} max={10000} defaultValue={1} required /></Field>
        <Field label={t("邀请人标识（选填）", "Inviter ID (optional)")}><Input name="inviterId" autoComplete="off" /></Field>
        <MomentField name="expiresAt" initial="" label={t("到期时间（默认 72 小时）", "Expiry (defaults to 72 hours)")} />
        <Button className="justify-self-start" type="submit" disabled={!enabled || issue.isPending || !!batch}>{t("生成邀请码", "Generate codes")}</Button>
      </form>
      <ErrorAlert error={conflicted(issue.error)
        ? t("上一次请求已生成邀请码，并且已有邀请码被使用或撤销。请在发放记录中查看，需要新的邀请码请再次生成。", "The last request did issue codes, and one of them has been used or revoked. See the issued codes below, or generate again for new ones.")
        : issue.error} />
      {batch && (
        <SecretDialog
          title={t("保存邀请码", "Save invitation codes")}
          description={t("批次 ", "Batch ") + batch.batchId + t("，每行一个邀请码。", ". One code per line.")}
          value={batch.items.map((item) => item.code).join("\n")}
          onClose={() => setBatch(undefined)}
        />
      )}
    </Section>
  );
}

function Redemptions({ id, close }: { id: string; close: () => void }) {
  const { api, scope } = useWorkspace();
  const t = useText();
  const { cursor, page } = useCursor(id);
  const query = useQuery({
    queryKey: ["beacon", scope, "invitations", "redemptions", id, cursor],
    queryFn: ({ signal }) => api.redemptions(scope, id, cursor, signal),
    gcTime: 0, staleTime: 0,
  }, api.client);
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[85svh] overflow-auto sm:max-w-xl">
        <DialogTitle>{t("核销记录", "Redemptions")}</DialogTitle>
        <DialogDescription className="break-all">{id}</DialogDescription>
        {query.error ? <ErrorAlert error={query.error} /> : (
          <List loading={query.isLoading} empty={!query.data?.items?.length && t("暂无记录", "No redemptions")}>
            {query.data?.items?.map((row) => (
              <ListItem key={row.reservationId} className="flex-wrap">
                <div className="min-w-0 break-all">
                  <p>{row.userId || row.reservationId}</p>
                  <p className="text-xs text-muted-foreground">{t("预留于 ", "Reserved ") + when(row.createdAt)}</p>
                  {row.confirmedAt && <p>{t("核销于 ", "Confirmed ") + when(row.confirmedAt)}</p>}
                  {row.status === "reserved" && <p>{t("到期于 ", "Expires ") + when(row.expiresAt)}</p>}
                </div>
                <Status value={row.status} />
              </ListItem>
            ))}
          </List>
        )}
        <Pager page={page(query.data?.nextCursor)} />
      </DialogContent>
    </Dialog>
  );
}

export function Invitations() {
  const t = useText();
  const { api, scope } = useWorkspace();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const batchId = useSearchTerm(filter);
  const { cursor, page } = useCursor(batchId);
  const query = useQuery({
    queryKey: ["beacon", scope, "invitations", "list", batchId, cursor],
    queryFn: ({ signal }) => api.invitations(scope, batchId, cursor, signal),
    staleTime: 0,
  }, api.client);
  const status = (query.error as { status?: number } | null)?.status;
  if (!query.data && (status === 404 || status === 403)) return <p role="status">{status === 404
    ? t("当前推广服务未提供邀请码接口，请检查服务地址和版本。", "Invitation codes are unavailable. Check the Beacon address and version.")
    : t("你无权管理此应用的邀请码。", "You do not have permission to manage invitation codes for this app.")}</p>;
  return (
    <>
      <Issue enabled={!!query.data} />
      <Section flush title={t("发放记录", "Issued codes")} action={
        <Input type="search" aria-label={t("按批次标识筛选", "Filter by batch ID")} placeholder={t("批次标识", "Batch ID")} value={filter} onChange={(e) => setFilter(e.target.value)} />
      }>
        <ErrorAlert error={query.error} />
        {(query.data || !query.error) && (
          <List loading={query.isLoading} empty={!query.data?.items?.length && t("暂无邀请码", "No invitation codes")}>
            {query.data?.items?.map((item) => (
              <ListItem key={item.id} className="flex-wrap">
                <div className="grid min-w-0 gap-1 break-all">
                  <div className="flex flex-wrap items-center gap-2"><Status value={item.status} />{item.codeHint && <code>••{item.codeHint}</code>}{item.id}</div>
                  <p>{t("批次 ", "Batch ") + item.batchId}{item.inviterId && t(" · 邀请人 ", " · Inviter ") + item.inviterId}</p>
                  <p>{t("已用 ", "Used ") + item.usedCount + "/" + item.maxUses + t(" · 预留 ", " · Reserved ") + item.reservedCount}</p>
                  <p className="text-xs text-muted-foreground">{when(item.createdAt)} · {item.expiresAt ? t("到期于 ", "Expires ") + when(item.expiresAt) : t("长期有效", "No expiry")}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setSelected(item.id)}>{t("核销记录", "Redemptions")}</Button>
                  {item.status === "active" && <ConfirmDialog
                    trigger={<Button size="sm" variant="outline">{t("撤销", "Revoke")}</Button>}
                    title={t("撤销邀请码？", "Revoke invitation code?")}
                    description={item.id + t(" 将无法再次使用，此操作不可撤销。", " will no longer be usable. This cannot be undone.")}
                    confirmLabel={t("确认撤销", "Confirm revocation")}
                    onConfirm={() => api.revoke(scope, item.id)}
                  />}
                </div>
              </ListItem>
            ))}
          </List>
        )}
        <Pager page={page(query.data?.nextCursor)} />
      </Section>
      {selected && <Redemptions id={selected} close={() => setSelected("")} />}
    </>
  );
}
