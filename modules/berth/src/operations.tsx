import { stateIcon } from "@luminyra/console/option-icons";
import { useHost } from "@luminyra/console/embed";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Button } from "@luminyra/console/ui/button";
import { Checkbox } from "@luminyra/console/ui/checkbox";
import { Disclosure } from "@luminyra/console/ui/disclosure";
import { Input } from "@luminyra/console/ui/input";
import { Textarea } from "@luminyra/console/ui/textarea";
import { Ban, CircleCheck, CircleDashed, Globe, Package, Plug, RefreshCw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { failure, segment, type Approval, type ApprovalScope, type Audit as Event, type Identity, type Plugin, type Policy, type Source, type Version } from "./api";
import { Manifest } from "./catalog";
import { State, date, dataURL, useRead, useAction, useText, useAPI, usePermission, panel, row, muted, jsonObject } from "./shared";
import { Written } from "./written";

const code = "max-h-64 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap wrap-anywhere";
const approvalStates = { PENDING: ["待审批", "Pending"], DONE: ["已执行", "Executed"], DENIED: ["已拒绝", "Denied"], CANCELLED: ["已取消", "Cancelled"], FAILED: ["执行失败", "Failed"], EXPIRED: ["已过期", "Expired"] } as const;
const stateOptions = Object.entries(approvalStates);
const auditLabels: Record<string, readonly [string, string]> = {
  success: ["成功", "Success"],
  denied: ["已拒绝", "Denied"],
  failed: ["失败", "Failed"],
  pending: ["处理中", "Pending"],
  user: ["用户", "User"],
  system: ["系统", "System"],
  service: ["服务", "Service"],
  install: ["安装", "Install"],
  plugin: ["插件", "Plugin"],
  approval: ["审批", "Approval"],
  policy: ["策略", "Policy"],
  "approval.cancel": ["取消审批", "Cancel approval"],
  "approval.decide": ["处理审批", "Decide approval"],
  "install.create": ["创建安装", "Create install"],
  "install.update": ["更新安装", "Update install"],
  "install.delete": ["删除安装", "Delete install"],
  publisher: ["提供方", "Publisher"],
  market: ["市场设置", "Market settings"],
  "market.update": ["修改市场设置", "Change market settings"],
  "plugin.suspend": ["停用或恢复插件", "Suspend or restore plugin"],
  "publisher.save": ["登记或改名提供方", "Register or rename publisher"],
  "publisher.update": ["认证或停用提供方", "Verify or suspend publisher"],
  "report.create": ["举报插件", "Report plugin"],
  "report.resolve": ["处理举报", "Resolve report"],
  "submission.create": ["提交版本", "Submit version"],
  "submission.review": ["审核版本", "Review version"],
  "submission.withdraw": ["撤回版本", "Withdraw version"],
};
function auditValue(t: ReturnType<typeof useText>, raw: string) {
  const label = auditLabels[raw];
  return label ? t(...label) : raw;
}

export function Approvals({ me, search }: { me?: Identity; search: string }) {
  const t = useText(), host = useHost()!;
  const params = new URLSearchParams(search);
  const requested = params.get("scope");
  const activeScope: ApprovalScope = me?.consoleApp || (requested === "app" && me?.admin) ? "app" : requested === "history" ? "history" : "pending";
  const callerId = params.get("machine") ?? "";
  const [draft, setDraft] = useState(callerId);
  const state = activeScope === "pending" ? "" : params.get("state") ?? "";
  const update = (values: Record<string, string>) => {
    for (const [key, v] of Object.entries(values)) { if (v) params.set(key, v); else params.delete(key); }
    host.history.push(host.base + "/approvals" + (params.size ? "?" + params : ""));
  };
  return (
    <>
      <div className={row} role="group" aria-label={t("审批范围", "Approval scope")}>
        {([...(me?.consoleApp ? [] : ["pending", "history"] as const), ...(me?.admin ? ["app" as const] : [])] as const).map(key => (
          <Button size="sm" variant={activeScope === key ? "secondary" : "ghost"} key={key} aria-pressed={activeScope === key}
            onClick={() => update({ scope: key === "pending" ? "" : key, state: "" })}>
            {key === "pending" ? t("待审批", "Pending") : key === "history" ? t("我的记录", "My history") : t("整个应用", "Application")}
          </Button>
        ))}
      </div>
      <form className={row} onSubmit={e => { e.preventDefault(); const next = draft.trim(); setDraft(next); update({ machine: next }); }}>
        <Input className="min-w-36 flex-1 sm:max-w-80" value={draft} onChange={e => setDraft(e.target.value)}
          placeholder={t("调用方标识", "Caller ID")} aria-label={t("调用方标识", "Caller ID")} />
        {activeScope !== "pending" && <SelectDropdown aria-label={t("审批状态", "Approval state")} className="w-auto" value={state || "all"}
          items={[{ value: "all", icon: <CircleDashed />, label: t("全部状态", "All states") }, ...stateOptions.map(([key, [zh, en]]) => ({ value: "APPROVAL_STATE_" + key, icon: stateIcon(key), label: t(zh, en) }))]}
          onChange={v => update({ state: v === "all" ? "" : v })} />}
        <Button type="submit" size="sm">{t("筛选", "Filter")}</Button>
        {(callerId || draft || state) && <Button type="button" size="sm" variant="ghost" onClick={() => { setDraft(""); update({ machine: "", state: "" }); }}>{t("清除筛选", "Clear filter")}</Button>}
      </form>
      <ApprovalList key={JSON.stringify([activeScope, state, callerId, me?.userId, me?.organizationId])} scope={activeScope} state={state} callerId={callerId} me={me} />
    </>
  );
}

function ApprovalList({ scope, state, callerId, me }: { scope: ApprovalScope; state: string; callerId: string; me?: Identity }) {
  const t = useText(), api = useAPI(), action = useAction();
  const [cursors, setCursors] = useState([""]);
  const cursor = cursors.at(-1)!;
  const query = useQuery({ queryKey: ["approval-page", me?.appId, me?.userId, me?.organizationId, scope, state, callerId, cursor],
    queryFn: ({ signal }) => api.approvalPage({ scope, state, callerId, cursor, limit: 100 }, signal), refetchInterval: 30000,
  }, api.client);
  const page = query.data;
  return <>
    {action.feedback}
    {page?.limited && <p role="status" className={muted}>{t("此版本的插件服务仅返回最近 100 条可见记录。筛选只涵盖这批记录，较早的记录可能未显示。", "This version of Berth returns only the latest 100 visible records. Filters cover that batch. Older matches may be missing.")}</p>}
    <State query={query} empty={!page?.items.length && !page?.limited} />
    {!query.error && page?.items.map(a => <Decision key={a.id} item={a} action={action} admin={scope === "app" && me?.admin ? me.userId : ""} />)}
    {(cursors.length > 1 || page?.next) && <div className={row}>
      <Button size="sm" variant="outline" disabled={cursors.length === 1} onClick={() => setCursors(c => c.slice(0, -1))}>{t("上一页", "Previous")}</Button>
      <span>{t("第 " + cursors.length + " 页", "Page " + cursors.length)}</span>
      <Button size="sm" variant="outline" disabled={!page?.next || !!query.error || query.isFetching} onClick={() => { if (page?.next) setCursors(c => [...c, page.next!]); }}>{t("下一页", "Next")}</Button>
    </div>}
  </>;
}
function Decision({ item: a, admin, action }: { item: Approval; admin: string; action: ReturnType<typeof useAction> }) {
  const t = useText(),
    api = useAPI(),
    { busy, run, ask } = action,
    [reason, setReason] = useState("");
  const pending = a.state === "APPROVAL_STATE_PENDING";
  const decide = (approve: boolean) => {
    const save = () => api.decide(a.id, approve, approve ? "" : reason, admin || undefined);
    const done = t("已处理", "Decision recorded");
    if (approve) ask(t("批准后立即执行这次工具调用，确认继续？", "Approving executes this call immediately. Continue?") + " · " + a.tool,
      t("批准并执行", "Approve & execute"), save, done);
    else void run(save, done);
  };
  // Of the others, Berth keeps only why the call was asked for.
  const answered = a.state === "APPROVAL_STATE_DENIED" || a.state === "APPROVAL_STATE_CANCELLED";
  const label = approvalStates[a.state.replace("APPROVAL_STATE_", "") as keyof typeof approvalStates];
  return (
    <section className={panel}>
      <div className={row}>
        <ShieldCheck size={18} />
        <h2 className="font-semibold">
          {a.pluginId} · {a.tool}
        </h2>
        <span className="ml-auto rounded-md bg-muted px-2 py-1 text-xs">{label ? t(label[0], label[1]) : a.state}</span>
      </div>
      <p className={muted}>
        {t("调用方", "Caller")} {a.callerId} · {t("所有者", "Owner")} {a.ownerId} · {date(a.createTime)} · {t("过期时间", "Expires")}{" "}
        {date(a.expireTime)}
      </p>
      <Written text={a.argumentsJson} label={t("调用参数", "Arguments")} />
      {pending ? (
        <div className={row}>
          <Input
            className="min-w-40 flex-1"
            placeholder={t("拒绝理由（可选）", "Reason for denial (optional)")}
            aria-label={t("拒绝理由", "Reason for denial")}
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
        <>
          <p>
            {a.decidedBy && <>{t("处理人", "Decided by")} {a.decidedBy}</>}
            {a.decidedBy && a.reason && " · "}
            {a.reason && <>{answered ? t("理由", "Reason") : t("请求说明", "Request")}{t("：", ": ")}{a.reason}</>}
          </p>
          {a.state === "APPROVAL_STATE_FAILED" && a.resultJson && <Written text={failure(a)} label={t("失败原因", "What went wrong")} />}
        </>
      )}
    </section>
  );
}

export function Sources() {
  const t = useText(),
    api = useAPI(),
    query = useRead<{ sources?: Source[] }>("console/sources"),
    { run, busy, ask, feedback } = useAction();
  const [report, setReport] = useState(""), [trusted, setTrusted] = useState(false);
  return (
    <>
      <form
        className={panel}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          const save = async () => {
            await api.request("console/sources", "POST", { ...Object.fromEntries(data), trusted: data.has("trusted") });
            form.reset();
            setTrusted(false);
          };
          if (data.has("trusted")) ask(t("信任此来源将自动批准其版本，继续？", "Trust this source and automatically approve its versions?") + " · " + data.get("url"),
            t("信任并添加", "Trust and add"), save);
          else void run(save);
        }}
      >
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["url", t("插件源地址", "Source URL")],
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
            <Checkbox name="trusted" checked={trusted} onCheckedChange={setTrusted} />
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
                      const r = await api.request<{ source?: Source; added?: string[]; skipped?: string[] }>(path + ":sync", "POST", {});
                      setReport(
                        [
                          s.url,
                          t("新增", "Added") + " · " + (r.added ?? []).join(", "),
                          t("跳过", "Skipped") + " · " + (r.skipped ?? []).join(", "),
                        ].join("\n"),
                      );
                      // The answer is a success also when the registry could not be read.
                      if (r.source?.syncError) throw new Error(r.source.syncError);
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
                onClick={() => ask(t("移除插件源？", "Remove source?") + " · " + s.url, t("移除", "Remove"), () => api.request(path, "DELETE"))}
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
    <Disclosure className={panel} summary={t("导入插件", "Import plugin")}>
      <form
        className="grid gap-3"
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
                const tarball = (await dataURL(file)).split(",")[1];
                await api.request("console/plugins:import", "POST", { pluginId, tarball, integrity: data.get("integrity"), approve: false });
              }
              form.reset();
            },
            t("已提交审核", "Submitted for review"),
          );
        }}
      >
        <SelectDropdown aria-label={t("插件类型", "Runtime")} value={remote ? "remote" : "hosted"}
          items={[{ value: "remote", icon: <Globe />, label: t("远程插件", "Remote plugin") }, { value: "hosted", icon: <Package />, label: "npm .tgz" }]}
          onChange={(value) => setRemote(value === "remote")} />
        <label>
          {t("插件标识", "Plugin ID")}
          <Input name="pluginId" required={remote} />
        </label>
        {remote ? (
          <>
            <label>
              {t("版本", "Version")}
              <Input name="version" required />
            </label>
            <label>
              {t("清单 JSON", "Manifest JSON")}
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
    </Disclosure>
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
          <SelectDropdown aria-label={t("选择插件", "Select plugin")} value={selected.id} onChange={setId}
            items={plugins.map((p) => ({ value: p.id, icon: <Plug />, label: p.name + " · " + p.id }))} />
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
    { busy, ask, feedback } = useAction(),
    [note, setNote] = useState("");
  const review = (approve: boolean) => {
    ask((approve ? t("确认批准此版本？", "Approve this version?") : t("确认拒绝此版本？", "Reject this version?")) + " · " + v.version +
      (!approve && v.review === "REVIEW_APPROVED" ? t("。此版本已批准，拒绝后，所有应用中使用它的安装会立即无法调用。", ". It is approved now. Installs that use it, in every app, stop working at once.") : ""),
      approve ? t("批准版本", "Approve version") : t("拒绝", "Reject"),
      () => api.request(path, "POST", { review: approve ? "REVIEW_APPROVED" : "REVIEW_REJECTED", note }));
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
      <Disclosure summary={t("清单 JSON", "Manifest JSON")}>
        <Written text={v.manifestJson} label={t("插件清单", "Manifest")} />
      </Disclosure>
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
    { ask, busy, feedback } = useAction(),
    [id, setId] = useState(""),
    [draft, setDraft] = useState<{ allowed?: boolean; version?: string; permissions?: string }>({}),
    permissions = usePermission();
  const list = query.data?.plugins ?? [],
    current = list.find((p) => p.pluginId === id),
    // Without a policy the app's default applies, which any saved one replaces.
    allowed = draft.allowed ?? current?.allowed;
  const selectPlugin = (next: string) => {
    if (next !== id) {
      setId(next);
      setDraft({});
    }
  };
  return (
    <>
      <State query={query} />
      <form
        className={panel}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          ask(t("确认替换此插件在整个应用中的策略？", "Replace this plugin policy for the whole app?") + " · " + id, t("保存应用策略", "Save app policy"), async () => {
            const toolPermissions = jsonObject(String(data.get("permissions")));
            if (Object.values(toolPermissions).some((v) => typeof v !== "string" || !Object.hasOwn(permissions, v) || v === "PERMISSION_UNSPECIFIED"))
              throw new Error(t("工具权限值无效", "Invalid permission"));
            await api.request("console/app/plugins/" + segment(id), "PUT", {
              allowed,
              pinnedVersion: data.get("version"),
              toolPermissions,
            });
            setDraft((latest) => latest === draft ? {} : latest);
          });
        }}
      >
        <label>
          {t("插件标识", "Plugin ID")}
          <Input required className="mt-2" value={id} onChange={(e) => selectPlugin(e.target.value.trim())} />
        </label>
        <div className="grid gap-3">
          <div className="grid gap-2">
            {t("在此应用中使用", "Use in this app")}
            <SelectDropdown aria-label={t("在此应用中使用", "Use in this app")} value={allowed === undefined ? "" : allowed ? "allow" : "deny"}
              placeholder={t("沿用应用默认", "App default")}
              items={[{ value: "allow", icon: <CircleCheck />, label: t("允许", "Allowed") }, { value: "deny", icon: <Ban />, label: t("禁止", "Denied") }]}
              onChange={(value) => setDraft({ ...draft, allowed: value === "allow" })} />
            {id && query.data && allowed === undefined && (
              <p className={muted}>{t("此插件还没有策略，目前沿用应用默认。保存后不再沿用，请先选择允许或禁止。", "This plugin has no policy and follows the app's default. A saved policy replaces the default, so choose first whether to allow it.")}</p>
            )}
          </div>
          <label>
            {t("固定版本", "Pinned version")}
            <Input
              name="version"
              className="mt-2"
              value={draft.version ?? current?.pinnedVersion ?? ""}
              onChange={(e) => setDraft({ ...draft, version: e.target.value })}
              placeholder={t("留空跟随最新批准版本", "Leave blank for latest approved")}
            />
          </label>
          <label>
            {t("工具权限", "Tool permissions")} · JSON
            <Textarea className="mt-2 font-mono" name="permissions" value={draft.permissions ?? JSON.stringify(current?.toolPermissions ?? {}, null, 2)}
              onChange={(e) => setDraft({ ...draft, permissions: e.target.value })} />
          </label>
          <p className={muted}>{'{"tool": "PERMISSION_ASK"}'} · PERMISSION_ALLOW / PERMISSION_ASK / PERMISSION_DENY</p>
        </div>
        <Button type="submit" disabled={busy || !query.data || allowed === undefined}>
          {t("保存应用策略", "Save app policy")}
        </Button>
        {feedback}
      </form>
      <div className="divide-y rounded-xl border bg-card">
        {list.map((p) => (
          <Button
            type="button"
            variant="ghost"
            key={p.pluginId}
            className={row + " w-full p-4 hover:bg-muted aria-pressed:bg-muted"}
            aria-pressed={p === current}
            onClick={() => selectPlugin(p.pluginId)}
          >
            <strong>{p.pluginId}</strong>
            <span className={muted}>{p.pinnedVersion}</span>
            <span className="ml-auto">{p.allowed ? t("允许", "Allowed") : t("禁止", "Denied")}</span>
          </Button>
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
        <Input className="min-w-36 flex-1" name="actor" placeholder={t("操作者标识", "Actor ID")} aria-label={t("操作者标识", "Actor ID")} />
        <Input className="min-w-36 flex-1" name="install" aria-label={t("安装标识", "Install ID")} placeholder={t("安装标识", "Install ID")} />
        <Button type="submit">{t("筛选", "Filter")}</Button>
      </form>
      <State query={query} empty={!query.data?.events?.length} />
      <div className="divide-y rounded-xl border bg-card">
        {query.data?.events?.map((e) => (
          <Disclosure key={e.id} className="p-4 wrap-anywhere" summary={
            <>
              <strong>{auditValue(t, e.action)}</strong> · {auditValue(t, e.outcome)} · {e.actorId} <span className={muted}>{date(e.occurTime)}</span>
            </>
          }>
            <p className="my-2">
              {auditValue(t, e.actorKind)} {e.onBehalfOf} · {auditValue(t, e.resourceType)} {e.resourceId} · {e.reason}
            </p>
            <pre className={code}>{e.attrsJson || "{}"}</pre>
          </Disclosure>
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
