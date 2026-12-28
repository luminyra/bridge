import { useText } from "./text";
import { Button } from "@luminyra/console/ui/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronDown, Plug, RefreshCw } from "lucide-react";
import { useState } from "react";
import { machinePattern } from "./api";
import { canManageInstall, type Approval, type Berth, type Identity, type Install } from "../../berth/src/api";

type Props = { berth: Berth; agent: string };

function Tools({ berth, install }: { berth: Berth; install: Install }) {
  const t = useText();
  const permissions: Record<string, string> = {
    PERMISSION_ASK: t("需要审批", "Approval required"),
    PERMISSION_ALLOW: t("允许调用", "Allowed"),
    PERMISSION_DENY: t("禁止调用", "Denied"),
  };
  const [open, setOpen] = useState(false);
  const tools = useQuery(
    {
      queryKey: ["tools", install.id, install.revision],
      queryFn: ({ signal }) => berth.listTools(install.id, signal),
      enabled: open,
    },
    berth.client,
  );
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-xs text-muted-foreground">{t("工具与生效权限", "Tools and effective permissions")}</summary>
      {tools.isLoading && <p role="status">{t("正在读取工具…", "Loading tools…")}</p>}
      {tools.error && <p role="alert">{tools.error.message}</p>}
      {tools.data?.length === 0 && <p>{t("暂无工具", "No tools")}</p>}
      {tools.data?.map((tool) => (
        <div key={tool.name} className="mt-2 rounded-lg bg-muted p-3">
          <div className="flex flex-wrap justify-between gap-1">
            <code>{tool.name}</code>
            <span>{permissions[tool.permission] ?? t("未指定", "Unspecified")}</span>
          </div>
          <p className="text-xs text-muted-foreground">{tool.description}</p>
        </div>
      ))}
    </details>
  );
}

function Review({ item, busy, decide }: { item: Approval; busy: boolean; decide: (approve: boolean) => void }) {
  const t = useText();
  const [confirm, setConfirm] = useState<boolean>();
  return (
    <li className="grid min-w-0 gap-2 border-t py-3">
      <div>
        {item.pluginId} · <code>{item.tool}</code>
      </div>
      {item.expireTime && <p className="text-xs text-muted-foreground">{t("到期时间", "Expires")} · {new Date(item.expireTime).toLocaleString(document.documentElement.lang)}</p>}
      <pre className="max-h-56 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap wrap-anywhere">{item.argumentsJson}</pre>
      {confirm === undefined ? (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => setConfirm(true)}>
            {t("允许一次", "Allow once")}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
            {t("拒绝", "Deny")}
          </Button>
        </div>
      ) : (
        <>
          <p>{confirm ? t("批准后将立即使用以上参数执行工具，请核对调用内容。", "Review the arguments above. Approving runs the tool immediately.") : t("拒绝后，本次调用不会执行。", "Denying this request prevents the tool call.")}</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setConfirm(undefined);
                decide(confirm);
              }}
            >
              {confirm ? t("确认执行", "Confirm and run") : t("确认拒绝", "Confirm denial")}
            </Button>
            <Button size="sm" disabled={busy} variant="quiet" onClick={() => setConfirm(undefined)}>
              {t("取消", "Cancel")}
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

function Access({ berth, agent }: Props) {
  const t = useText();
  const identity = useQuery({
    queryKey: ["console/me"],
    queryFn: ({ signal }) => berth.request<Identity>("console/me", "GET", undefined, signal),
    staleTime: 0,
  }, berth.client);
  const installs = useQuery({ queryKey: ["installs"], queryFn: ({ signal }) => berth.listInstalls(signal), staleTime: 0 }, berth.client);
  const approvals = useQuery(
    {
      queryKey: ["approvals", agent],
      queryFn: ({ signal }) => berth.approvalPage({ scope: "pending", callerId: agent, limit: 100 }, signal),
      staleTime: 0,
      refetchInterval: 15000,
    },
    berth.client,
  );
  const change = useMutation(
    {
      mutationFn: (send: () => Promise<void>) => send(),
      onSettled: () => berth.refresh(),
    },
    berth.client,
  );
  const busy = change.isPending;
  return (
    <div className="mt-3 grid min-w-0 gap-3 wrap-anywhere">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {t("仅修改 Berth 中机器 ID 为", "Changes apply only to the Berth grants of")} <code>{agent}</code>{t(" 的授权。执行节点需登记该身份并配置 Berth。新增工具后重启 Agent 以刷新工具列表。", ". Register this identity on the worker and configure Berth. Restart the agent after adding tools.")}
        </p>
        <Button
          size="sm"
          variant="quiet"
          disabled={busy || identity.isFetching || installs.isFetching || approvals.isFetching}
          onClick={() => {
            change.reset();
            void berth.refresh();
          }}
        >
          <RefreshCw />
          {t("刷新插件", "Refresh plugins")}
        </Button>
      </div>
      {change.error && (
        <p className="text-destructive" role="alert">
          {change.error.message}
        </p>
      )}
      <h4 className="font-medium">{t("已安装插件", "Installed plugins")}</h4>
      {identity.error && <p role="alert">{identity.error.message}</p>}
      {installs.isPending && <p role="status">{t("正在读取插件…", "Loading plugins…")}</p>}
      {installs.error && <p role="alert">{installs.error.message}</p>}
      {installs.data?.length === 0 && <p>{t("请先在 Berth 安装插件。", "Install a plugin in Berth first.")}</p>}
      {installs.data?.map((install) => {
        const writable = !identity.error && canManageInstall(install, identity.data);
        const scope = install.scope === "SCOPE_ORG" ? t("组织", "Organization") : t("个人", "Personal");
        const owner = scope + " · " + install.ownerId;
        const explicit = install.agents?.[agent];
        const on = explicit ?? install.agentsDefault;
        const valid = /^[1-9]\d*$/.test(install.revision);
        const tip = !install.enabled
          ? t("插件已全局停用，请在 Berth 启用", "Globally disabled. Enable this plugin in Berth.")
          : !valid
            ? t("缺少版本号，请刷新", "Missing revision. Refresh to retry.")
            : (explicit === undefined ? t("沿用默认设置", "Default") : t("单独设置", "Override")) + (on ? t(" · 已关联", " · Linked") : t(" · 未关联", " · Unlinked"));
        return (
          <div key={install.id} role="group" aria-label={install.pluginId + " · " + owner} className="grid min-w-0 gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium">
                  {install.pluginId} <span className="text-xs text-muted-foreground">{install.version}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {owner}
                  {!identity.isPending && !writable && t(" · 只读", " · Read only")}
                </p>
                <p className="text-xs text-muted-foreground">{tip}</p>
              </div>
              {install.enabled && writable && (
                <Button
                  size="sm"
                  variant={on ? "outline" : "secondary"}
                  disabled={busy || !valid || !!installs.error}
                  onClick={() => change.mutate(() => berth.updateInstall(install, { agents: { [agent]: !on } }))}
                >
                  {on ? t("禁用关联", "Unlink") : t("关联插件", "Link plugin")}
                </Button>
              )}
            </div>
            <Tools berth={berth} install={install} />
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-medium">{t("当前 Agent 待审批调用", "Pending calls for this agent")}</h4>
        <a href={"#/berth/approvals?machine=" + encodeURIComponent(agent)} className="text-sm text-brand-ink hover:underline">
          {t("查看机器审批", "View machine approvals")}
        </a>
      </div>
      {approvals.isPending && <p role="status">{t("正在读取审批…", "Loading approvals…")}</p>}
      {approvals.error && <p role="alert">{approvals.error.message}</p>}
      {approvals.data?.limited && <p className="text-muted-foreground">{t("旧版 Berth 只在最近 100 条待审批记录中查找此 Agent 的请求。", "This older Berth service searches the latest 100 pending calls for this agent.")}</p>}
      {!approvals.data?.limited && !approvals.error && approvals.data?.items.length === 0 && <p className="text-muted-foreground">{t("待审批列表中没有此 Agent 的请求。", "No pending calls for this agent.")}</p>}
      {approvals.data?.next && <p className="text-muted-foreground">{t("此处展示最近 100 条，请在机器审批页查看其余记录。", "Showing the latest 100. Open machine approvals to see the rest.")}</p>}
      <ul>
        {approvals.data?.items.map((item) => (
          <Review
            key={item.id}
            item={item}
            busy={busy || !!approvals.error}
            decide={(approve) => change.mutate(() => berth.decide(item.id, approve, ""))}
          />
        ))}
      </ul>
    </div>
  );
}

export function Plugins({ berth, machine, signedIn }: { berth: Berth; machine?: string; signedIn: boolean }) {
  const t = useText();
  const [open, setOpen] = useState(false);
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="quiet" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Plug />
          {t("插件与工具", "Plugins and tools")}
          <ChevronDown className={open ? "rotate-180" : ""} />
        </Button>
        <a href="#/berth" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          {t("进入 Berth", "Open Berth")}
          <ArrowUpRight className="size-4" />
        </a>
      </div>
      {open &&
        (!machine || !new RegExp("^" + machinePattern + "$").test(machine) ? (
          <p className="mt-2 text-muted-foreground">{t("请在 Agent 停止时编辑配置，填写 Berth 机器 ID。", "Stop the agent, edit its settings and enter a Berth machine ID.")}</p>
        ) : signedIn ? (
          <Access key={machine} berth={berth} agent={machine} />
        ) : (
          <p className="mt-2">{t("请先进入 Berth 登录。", "Open Berth to sign in first.")}</p>
        ))}
    </section>
  );
}
