import { Button } from "@luminyra/console/ui/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronDown, Plug, RefreshCw } from "lucide-react";
import { useState } from "react";
import { machinePattern } from "./api";
import type { Approval, Berth, Install } from "../../berth/src/api";

type Props = { berth: Berth; agent: string };
const permissions: Record<string, string> = {
  PERMISSION_ASK: "需要审批",
  PERMISSION_ALLOW: "允许调用",
  PERMISSION_DENY: "禁止调用",
};

function Tools({ berth, install }: { berth: Berth; install: Install }) {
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
      <summary className="cursor-pointer text-xs text-muted-foreground">工具与生效权限</summary>
      {tools.isLoading && <p role="status">正在读取工具…</p>}
      {tools.error && <p role="alert">{tools.error.message}</p>}
      {tools.data?.length === 0 && <p>暂无工具</p>}
      {tools.data?.map((tool) => (
        <div key={tool.name} className="mt-2 rounded-lg bg-muted p-3">
          <div className="flex flex-wrap justify-between gap-1">
            <code>{tool.name}</code>
            <span>{permissions[tool.permission] ?? "未指定"}</span>
          </div>
          <p className="text-xs text-muted-foreground">{tool.description}</p>
        </div>
      ))}
    </details>
  );
}

function Review({ item, busy, decide }: { item: Approval; busy: boolean; decide: (approve: boolean) => void }) {
  const [confirm, setConfirm] = useState<boolean>();
  return (
    <li className="grid min-w-0 gap-2 border-t py-3">
      <div>
        {item.pluginId} · <code>{item.tool}</code>
      </div>
      {item.expireTime && <p className="text-xs text-muted-foreground">到期时间 · {new Date(item.expireTime).toLocaleString("zh-CN")}</p>}
      <pre className="max-h-56 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap wrap-anywhere">{item.argumentsJson}</pre>
      {confirm === undefined ? (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => setConfirm(true)}>
            允许一次
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
            拒绝
          </Button>
        </div>
      ) : (
        <>
          <p>{confirm ? "批准后将立即使用以上参数执行工具，请核对调用内容。" : "拒绝后，本次调用不会执行。"}</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setConfirm(undefined);
                decide(confirm);
              }}
            >
              {confirm ? "确认执行" : "确认拒绝"}
            </Button>
            <Button size="sm" disabled={busy} variant="quiet" onClick={() => setConfirm(undefined)}>
              取消
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

function Access({ berth, agent }: Props) {
  const installs = useQuery({ queryKey: ["installs"], queryFn: ({ signal }) => berth.listInstalls(signal), staleTime: 0 }, berth.client);
  const approvals = useQuery(
    {
      queryKey: ["approvals", agent],
      queryFn: async ({ signal }) =>
        (await berth.listApprovals(signal)).filter((a) => a.callerId === agent && a.state === "APPROVAL_STATE_PENDING"),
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
          仅修改 Berth 中机器 ID 为 <code>{agent}</code> 的授权。执行节点需登记该身份并配置 Berth。新增工具后重启 Agent 以刷新工具列表。
        </p>
        <Button
          size="sm"
          variant="quiet"
          disabled={busy || installs.isFetching || approvals.isFetching}
          onClick={() => {
            change.reset();
            void berth.refresh();
          }}
        >
          <RefreshCw />
          刷新插件
        </Button>
      </div>
      {change.error && (
        <p className="text-destructive" role="alert">
          {change.error.message}
        </p>
      )}
      <h4 className="font-medium">已安装插件</h4>
      {installs.isPending && <p role="status">正在读取插件…</p>}
      {installs.error && <p role="alert">{installs.error.message}</p>}
      {installs.data?.length === 0 && <p>请先在 Berth 安装插件。</p>}
      {installs.data?.map((install) => {
        const explicit = install.agents?.[agent];
        const on = explicit ?? install.agentsDefault;
        const valid = /^[1-9]\d*$/.test(install.revision);
        const tip = !install.enabled
          ? "插件已全局停用，请在 Berth 启用"
          : !valid
            ? "缺少版本号，请刷新"
            : (explicit === undefined ? "沿用默认设置" : "单独设置") + (on ? " · 已关联" : " · 未关联");
        return (
          <div key={install.id} className="grid min-w-0 gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium">
                  {install.pluginId} <span className="text-xs text-muted-foreground">{install.version}</span>
                </div>
                <p className="text-xs text-muted-foreground">{tip}</p>
              </div>
              {install.enabled && (
                <Button
                  size="sm"
                  variant={on ? "outline" : "secondary"}
                  disabled={busy || !valid || !!installs.error}
                  onClick={() => change.mutate(() => berth.updateInstall(install, { agents: { [agent]: !on } }))}
                >
                  {on ? "禁用关联" : "关联插件"}
                </Button>
              )}
            </div>
            <Tools berth={berth} install={install} />
          </div>
        );
      })}
      <h4 className="font-medium">当前 Agent 待审批调用</h4>
      {approvals.isPending && <p role="status">正在读取审批…</p>}
      {approvals.error && <p role="alert">{approvals.error.message}</p>}
      {approvals.data?.length === 0 && <p className="text-muted-foreground">最近 100 条待审批调用中没有此 Agent 的请求。</p>}
      <ul>
        {approvals.data?.map((item) => (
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
  const [open, setOpen] = useState(false);
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="quiet" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Plug />
          插件与工具
          <ChevronDown className={open ? "rotate-180" : ""} />
        </Button>
        <a href="#/berth" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          进入 Berth
          <ArrowUpRight className="size-4" />
        </a>
      </div>
      {open &&
        (!machine || !new RegExp("^" + machinePattern + "$").test(machine) ? (
          <p className="mt-2 text-muted-foreground">请在 Agent 停止时编辑配置，填写 Berth 机器 ID。</p>
        ) : signedIn ? (
          <Access key={machine} berth={berth} agent={machine} />
        ) : (
          <p className="mt-2">请先进入 Berth 登录。</p>
        ))}
    </section>
  );
}
