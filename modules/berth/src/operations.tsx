import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Textarea } from "@luminyra/console/ui/textarea";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { segment, type Approval, type Audit as Event, type Identity, type Plugin, type Policy, type Source, type Version } from "./api";
import { Manifest } from "./catalog";
import { State, date, useRead, useAction, useText, useAPI, usePermission, panel, row, field, muted, jsonObject } from "./shared";

const code = "max-h-64 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap wrap-anywhere";
export function Approvals({ me, machine }: { me?: Identity; machine?: string }) {
  const t = useText(),
    [scope, setScope] = useState("pending");
  const action = useAction();
  const app = scope === "app" && me?.admin;
  const query = useRead<{ approvals?: Approval[] }>(
    app ? "console/app/approvals?limit=100" : scope === "history" ? "approvals?all=true&limit=100" : "approvals?limit=100",
  );
  const items = query.data?.approvals?.filter((a) => !machine || a.callerId === machine);
  return (
    <>
      {machine && (
        <div className={row}>
          <span className="min-w-0 break-all">{t("调用方", "Caller")} · {machine}</span>
          <a className="underline" href="#/berth/approvals">{t("清除筛选", "Clear filter")}</a>
          <span className={muted}>{t("仅筛选当前列表中最多 100 条记录", "Filtered within the current list of up to 100 records")}</span>
        </div>
      )}
      <div className={row}>
        {[
          ["pending", t("待审批", "Pending")],
          ["history", t("我的记录", "My history")],
          ...(me?.admin ? [["app", t("整个应用", "Application")]] : []),
        ].map(([key, label]) => (
          <Button size="sm" variant={scope === key ? "secondary" : "ghost"} key={key} aria-pressed={scope === key} onClick={() => setScope(key)}>
            {label}
          </Button>
        ))}
      </div>
      {action.feedback}
      <State query={query} empty={!items?.length} />
      {items?.map((a) => (
        <Decision key={scope + a.id} item={a} action={action} admin={app ? me.userId : ""} />
      ))}
    </>
  );
}
function Decision({ item: a, admin, action }: { item: Approval; admin: string; action: ReturnType<typeof useAction> }) {
  const t = useText(),
    api = useAPI(),
    { busy, run } = action,
    [reason, setReason] = useState("");
  const pending = a.state === "APPROVAL_STATE_PENDING";
  const decide = (approve: boolean) => {
    if (approve && !confirm(t("批准后立即执行这次工具调用，确认继续？", "Approving executes this call immediately. Continue?"))) return;
    void run(() => api.decide(a.id, approve, reason, admin || undefined), t("已处理", "Decision recorded"));
  };
  const labels: Record<string, string> = {
    PENDING: t("待审批", "Pending"),
    DONE: t("已执行", "Executed"),
    DENIED: t("已拒绝", "Denied"),
    CANCELLED: t("已取消", "Cancelled"),
    FAILED: t("执行失败", "Failed"),
    EXPIRED: t("已过期", "Expired"),
  };
  return (
    <section className={panel}>
      <div className={row}>
        <ShieldCheck size={18} />
        <h2 className="font-semibold">
          {a.pluginId} · {a.tool}
        </h2>
        <span className="ml-auto rounded-md bg-muted px-2 py-1 text-xs">{labels[a.state.replace("APPROVAL_STATE_", "")] || a.state}</span>
      </div>
      <p className={muted}>
        {t("调用方", "Caller")} {a.callerId} · {t("所有者", "Owner")} {a.ownerId} · {date(a.createTime)} · {t("过期时间", "Expires")}{" "}
        {date(a.expireTime)}
      </p>
      <pre className={code}>{a.argumentsJson}</pre>
      {pending ? (
        <div className={row}>
          <Input
            className="min-w-40 flex-1"
            placeholder={t("审批意见", "Decision reason")}
            aria-label={t("审批意见", "Decision reason")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button variant="destructive" disabled={busy} onClick={() => decide(false)}>
            {t("拒绝", "Deny")}
          </Button>
          <Button disabled={busy} onClick={() => decide(true)}>
            {t("批准并执行", "Approve & execute")}
          </Button>
        </div>
      ) : (
        <p>
          {a.decidedBy} {a.reason}
        </p>
      )}
    </section>
  );
}

export function Sources() {
  const t = useText(),
    api = useAPI(),
    query = useRead<{ sources?: Source[] }>("console/sources"),
    { run, busy, feedback } = useAction();
  const [report, setReport] = useState("");
  return (
    <>
      <form
        className={panel}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          if (data.has("trusted") && !confirm(t("信任此来源将自动批准其版本，继续？", "Trust this source and automatically approve its versions?")))
            return;
          void run(async () => {
            await api.request("console/sources", "POST", { ...Object.fromEntries(data), trusted: data.has("trusted") });
            form.reset();
          });
        }}
      >
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["url", t("插件源 URL", "Source URL")],
            ["npmUrl", "npm URL"],
            ["distUrl", "Distribution URL"],
          ].map(([name, label]) => (
            <label key={name}>
              {label}
              <Input type="url" className="mt-2" name={name} required={name === "url"} placeholder="https://…" />
            </label>
          ))}
        </div>
        <div className={row}>
          <label className={row}>
            <input type="checkbox" name="trusted" />
            {t("信任此来源并自动批准", "Trust source and auto-approve")}
          </label>
          <Button className="ml-auto" type="submit" disabled={busy}>
            {t("添加插件源", "Add source")}
          </Button>
        </div>
        {feedback}
        {report && <pre className={code}>{report}</pre>}
      </form>
      <State query={query} empty={!query.data?.sources?.length} />
      {query.data?.sources?.map((s) => {
        const path = "console/sources/" + segment(s.id);
        return (
          <section key={s.id} className={panel}>
            <div className={row}>
              <h2 className="font-semibold">{s.url}</h2>
              <span className={muted}>{s.trusted ? t("已信任", "Trusted") : t("人工审核", "Manual review")}</span>
            </div>
            <div className={row}>
              <span className={muted}>
                {t("上次同步", "Last sync")} · {date(s.syncTime)}
              </span>
              <Button
                className="ml-auto"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run(
                    async () => {
                      setReport("");
                      const r = await api.request<{ added?: string[]; skipped?: string[] }>(path + ":sync", "POST", {});
                      setReport(
                        [
                          s.url,
                          t("新增", "Added") + " · " + (r.added ?? []).join(", "),
                          t("跳过", "Skipped") + " · " + (r.skipped ?? []).join(", "),
                        ].join("\n"),
                      );
                    },
                    t("同步完成", "Synced"),
                  )
                }
              >
                <RefreshCw />
                {t("同步", "Sync")}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (confirm(t("移除插件源？", "Remove source?"))) void run(() => api.request(path, "DELETE"));
                }}
              >
                {t("移除", "Remove")}
              </Button>
            </div>
            {s.syncError && (
              <p role="alert" className="text-destructive">
                {s.syncError}
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}
// Berth's default compressed package limit, before Base64 encoding.
const packageMiB = 20;
function Import() {
  const t = useText(),
    api = useAPI(),
    { busy, run, feedback } = useAction(),
    [remote, setRemote] = useState(true);
  return (
    <details className={panel}>
      <summary className="cursor-pointer font-medium">{t("导入插件", "Import plugin")}</summary>
      <form
        className="mt-4 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          void run(
            async () => {
              const pluginId = data.get("pluginId");
              if (remote) {
                const manifestJson = String(data.get("manifestJson"));
                jsonObject(manifestJson);
                await api.request("console/plugins:addRemote", "POST", { pluginId, version: data.get("version"), manifestJson, approve: false });
              } else {
                const file = data.get("file") as File;
                if (file.size > packageMiB * 1024 ** 2)
                  throw new Error(t(`压缩包过大，请选择不超过 ${packageMiB} MiB 的文件。`, `Package too large. Choose a file up to ${packageMiB} MiB.`));
                const tarball = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(String(reader.result).split(",")[1]);
                  reader.onerror = () => reject(reader.error);
                  reader.readAsDataURL(file);
                });
                await api.request("console/plugins:import", "POST", { pluginId, tarball, integrity: data.get("integrity"), approve: false });
              }
              form.reset();
            },
            t("已提交审核", "Submitted for review"),
          );
        }}
      >
        <select
          className={field}
          aria-label={t("插件类型", "Runtime")}
          value={remote ? "remote" : "hosted"}
          onChange={(e) => setRemote(e.target.value === "remote")}
        >
          <option value="remote">{t("远程插件", "Remote plugin")}</option>
          <option value="hosted">npm .tgz</option>
        </select>
        <label>
          {t("插件 ID", "Plugin ID")}
          <Input name="pluginId" required={remote} />
        </label>
        {remote ? (
          <>
            <label>
              {t("版本", "Version")}
              <Input name="version" required />
            </label>
            <label>
              Manifest JSON
              <Textarea name="manifestJson" required />
            </label>
          </>
        ) : (
          <>
            <label>
              npm .tgz <span className={muted}>{t(`最大 ${packageMiB} MiB`, `Up to ${packageMiB} MiB`)}</span>
              <Input name="file" type="file" accept=".tgz" required />
            </label>
            <label>
              Integrity
              <Input name="integrity" />
            </label>
          </>
        )}
        <Button type="submit" disabled={busy}>
          {t("提交审核", "Submit for review")}
        </Button>
        {feedback}
      </form>
    </details>
  );
}
export function Reviews() {
  const query = useRead<{ plugins?: Plugin[] }>("console/plugins"),
    t = useText(),
    [id, setId] = useState("");
  const plugins = query.data?.plugins ?? [],
    selected = plugins.find((p) => p.id === id) ?? plugins[0];
  return (
    <>
      <Import />
      <State query={query} empty={!plugins.length} />
      {selected && (
        <>
          <select className={field} aria-label={t("选择插件", "Select plugin")} value={selected.id} onChange={(e) => setId(e.target.value)}>
            {plugins.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.id}
              </option>
            ))}
          </select>
          <Versions key={selected.id} id={selected.id} />
        </>
      )}
    </>
  );
}
function Versions({ id }: { id: string }) {
  const path = "console/plugins/" + segment(id) + "/versions",
    query = useRead<{ versions?: Version[] }>(path);
  return (
    <>
      <State query={query} empty={!query.data?.versions?.length} />
      {query.data?.versions?.map((v) => (
        <Review key={v.version} path={path + "/" + segment(v.version) + ":review"} v={v} />
      ))}
    </>
  );
}
function Review({ v, path }: { v: Version; path: string }) {
  const t = useText(),
    api = useAPI(),
    { busy, run, feedback } = useAction(),
    [note, setNote] = useState("");
  const review = (approve: boolean) => {
    if (confirm(approve ? t("确认批准此版本？", "Approve this version?") : t("确认拒绝此版本？", "Reject this version?")))
      void run(() => api.request(path, "POST", { review: approve ? "REVIEW_APPROVED" : "REVIEW_REJECTED", note }));
  };
  return (
    <section className={panel}>
      <h2 className="font-semibold">
        {v.version} ·{" "}
        {v.review === "REVIEW_APPROVED" ? t("已批准", "Approved") : v.review === "REVIEW_REJECTED" ? t("已拒绝", "Rejected") : t("待审核", "Pending")}
      </h2>
      <p className={muted}>
        {v.integrity} {v.reviewNote}
      </p>
      <Manifest version={v} />
      <details>
        <summary className="cursor-pointer">Manifest JSON</summary>
        <pre className={code}>{v.manifestJson}</pre>
      </details>
      <div className={row}>
        <Input
          className="min-w-40 flex-1"
          aria-label={t("审核意见", "Review note")}
          placeholder={t("审核意见", "Review note")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button disabled={busy || v.review === "REVIEW_REJECTED"} variant="destructive" onClick={() => review(false)}>
          {t("拒绝", "Reject")}
        </Button>
        <Button disabled={busy || v.review === "REVIEW_APPROVED"} onClick={() => review(true)}>
          {t("批准版本", "Approve version")}
        </Button>
      </div>
      {feedback}
    </section>
  );
}
export function Policies() {
  const query = useRead<{ plugins?: Policy[] }>("console/app/plugins"),
    t = useText(),
    api = useAPI(),
    { run, busy, feedback } = useAction(),
    [id, setId] = useState(""),
    permissions = usePermission();
  const list = query.data?.plugins ?? [],
    current = list.find((p) => p.pluginId === id);
  return (
    <>
      <State query={query} />
      <form
        className={panel}
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirm(t("确认替换此插件在整个应用中的策略？", "Replace this plugin policy for the whole app?"))) return;
          const data = new FormData(e.currentTarget);
          void run(async () => {
            const toolPermissions = jsonObject(String(data.get("permissions")));
            if (Object.values(toolPermissions).some((v) => typeof v !== "string" || !Object.hasOwn(permissions, v) || v === "PERMISSION_UNSPECIFIED"))
              throw new Error(t("工具权限值无效", "Invalid permission"));
            await api.request("console/app/plugins/" + segment(id), "PUT", {
              allowed: data.has("allowed"),
              pinnedVersion: data.get("version"),
              toolPermissions,
            });
          });
        }}
      >
        <label>
          {t("插件 ID", "Plugin ID")}
          <Input required className="mt-2" value={id} onChange={(e) => setId(e.target.value.trim())} />
        </label>
        <div className="grid gap-3" key={JSON.stringify(current) || id}>
          <label className={row}>
            <input type="checkbox" name="allowed" defaultChecked={current?.allowed} />
            {t("允许此应用安装", "Allow installation in this app")}
          </label>
          <label>
            {t("固定版本", "Pinned version")}
            <Input
              name="version"
              className="mt-2"
              defaultValue={current?.pinnedVersion || ""}
              placeholder={t("留空跟随最新批准版本", "Leave blank for latest approved")}
            />
          </label>
          <label>
            {t("工具权限", "Tool permissions")} · JSON
            <Textarea className="mt-2 font-mono" name="permissions" defaultValue={JSON.stringify(current?.toolPermissions ?? {}, null, 2)} />
          </label>
          <p className={muted}>{'{"tool": "PERMISSION_ASK"}'} · PERMISSION_ALLOW / PERMISSION_ASK / PERMISSION_DENY</p>
        </div>
        <Button type="submit" disabled={busy || !query.data}>
          {t("保存应用策略", "Save app policy")}
        </Button>
        {feedback}
      </form>
      <div className="divide-y rounded-xl border bg-card">
        {list.map((p) => (
          <button
            type="button"
            key={p.pluginId}
            className={row + " w-full p-4 hover:bg-muted aria-pressed:bg-muted"}
            aria-pressed={p === current}
            onClick={() => setId(p.pluginId)}
          >
            <strong>{p.pluginId}</strong>
            <span className={muted}>{p.pinnedVersion}</span>
            <span className="ml-auto">{p.allowed ? t("允许", "Allowed") : t("禁止", "Denied")}</span>
          </button>
        ))}
      </div>
    </>
  );
}
export function Audit() {
  const t = useText(),
    [filter, setFilter] = useState(""),
    [pages, setPages] = useState([""]);
  const query = useRead<{ events?: Event[]; nextCursor?: string }>(
    "console/app/audit?limit=50" + filter + "&cursor=" + encodeURIComponent(pages.at(-1)!),
  );
  return (
    <>
      <form
        className={row}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setPages([""]);
          setFilter("&actorId=" + encodeURIComponent(String(data.get("actor"))) + "&installId=" + encodeURIComponent(String(data.get("install"))));
        }}
      >
        <Input className="min-w-36 flex-1" name="actor" placeholder={t("操作者 ID", "Actor ID")} aria-label={t("操作者 ID", "Actor ID")} />
        <Input className="min-w-36 flex-1" name="install" aria-label={t("安装 ID", "Install ID")} placeholder={t("安装 ID", "Install ID")} />
        <Button type="submit">{t("筛选", "Filter")}</Button>
      </form>
      <State query={query} empty={!query.data?.events?.length} />
      <div className="divide-y rounded-xl border bg-card">
        {query.data?.events?.map((e) => (
          <details key={e.id} className="p-4 wrap-anywhere">
            <summary className="cursor-pointer">
              <strong>{e.action}</strong> · {e.outcome} · {e.actorId} <span className={muted}>{date(e.occurTime)}</span>
            </summary>
            <p className="my-2">
              {e.actorKind} {e.onBehalfOf} · {e.resourceType} {e.resourceId} · {e.reason}
            </p>
            <pre className={code}>{e.attrsJson || "{}"}</pre>
          </details>
        ))}
      </div>
      <div className={row}>
        <Button size="sm" variant="outline" disabled={pages.length === 1} onClick={() => setPages(pages.slice(0, -1))}>
          {t("上一页", "Previous")}
        </Button>
        {pages.length}
        <Button size="sm" variant="outline" disabled={!query.data?.nextCursor} onClick={() => setPages([...pages, query.data!.nextCursor!])}>
          {t("下一页", "Next")}
        </Button>
      </div>
    </>
  );
}
