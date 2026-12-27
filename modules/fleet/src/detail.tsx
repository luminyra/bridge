import { destination, useText } from "./text";
import { useServices } from "@/context/services";
import { Button } from "@luminyra/console/ui/button";
import { Textarea } from "@luminyra/console/ui/textarea";
import { CircleStop, Pencil, Play, RotateCw, Send, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { type Action, type Agent, type Entry, type Fleet } from "./api";
import { Plugins } from "./plugins";
import { Resources } from "./resources";
import { State } from "./state";

function Events({ events }: { events: Entry[] }) {
  const t = useText();
  const time = (at: string) => new Date(at).toLocaleTimeString(document.documentElement.lang, { hour12: false });
  const labels: Record<string, string> = {
    ready: t("会话就绪", "Session ready"),
    "node.assigned": t("已分配节点", "Worker assigned"),
    "sandbox.creating": t("正在申请沙箱", "Requesting sandbox"),
    "sandbox.created": t("已创建沙箱", "Sandbox created"),
    "sandbox.released": t("已受理沙箱释放", "Sandbox release requested"),
    "sandbox.failed": t("沙箱异常", "Sandbox failed"),
    error: t("错误", "Error"),
    "user.message": t("你", "You"),
    "assistant.message": "Agent",
    "process.starting": t("启动进程", "Starting process"),
    "process.stopped": t("进程已停止", "Process stopped"),
    "process.failed": t("进程异常", "Process failed"),
    "berth.connected": t("Berth 已连接 · 可用工具数", "Berth connected · Available tools"),
    "berth.failed": t("Berth 工具发现失败，请检查节点登记和服务配置", "Berth tool discovery failed. Check worker registration and service settings."),
    "berth.disabled": t("本机未配置 Berth 服务，插件工具未启用", "Berth is not configured on this host. Plugin tools are disabled."),
    "approval.pending": t("等待插件审批", "Waiting for plugin approval"),
    "approval.done": t("审批通过 · 已返回工具结果", "Approved · Tool result returned"),
    "approval.denied": t("插件调用被拒绝", "Plugin call denied"),
    "approval.expired": t("审批已过期", "Approval expired"),
    "approval.failed": t("插件调用或结果读取失败", "Plugin call or result retrieval failed"),
    "approval.cancelled": t("审批已取消", "Approval cancelled"),
    "approval.cancel_failed": t("未能确认取消，请在 Berth 核对审批", "Cancellation unconfirmed. Check the approval in Berth."),
    "approval.cancel_conflict": t("审批已处理或过期，无法取消", "Approval already processed or expired"),
    "approval.timeout": t("等待审批超时", "Approval timed out"),
    "tool.started": t("调用工具", "Calling tool"),
    "tool.completed": t("工具执行结束", "Tool finished"),
    "run.started": t("开始任务", "Task started"),
    "run.completed": t("任务完成", "Task completed"),
    "run.aborted": t("任务已取消", "Task cancelled"),
    "run.failed": t("任务失败", "Task failed"),
  };
  return (
    <ol className="mt-3 grid max-h-96 divide-y overflow-auto">
      {events.toReversed().map((e) => (
        <li key={e.at + e.type} className="grid gap-1 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <strong title={e.type} className={/failed|error/.test(e.type) ? "text-destructive" : "text-foreground"}>
              {labels[e.type] ?? e.type}
            </strong>
            {!!(e.input || e.output) && (
              <span>
                {t("输入", "Input")} {e.input ?? 0} · {t("输出", "Output")} {e.output ?? 0} tokens
              </span>
            )}
            <time className="ml-auto tabular-nums" title={new Date(e.at).toLocaleString(document.documentElement.lang)}>
              {time(e.at)}
            </time>
          </div>
          {e.type === "node.assigned" && e.assignedNode && e.assignedNode !== e.text && (
            <span className="wrap-anywhere">{t("节点", "Worker")} · {e.assignedNode}</span>
          )}
          {e.sandboxId && e.sandboxId !== e.text && <span className="wrap-anywhere">{t("沙箱", "Sandbox")} · {e.sandboxId}</span>}
          {e.text && <p className="whitespace-pre-wrap wrap-anywhere">{e.text}</p>}
        </li>
      ))}
      {!events.length && <li className="py-6 text-center text-muted-foreground">{t("暂无事件", "No events yet")}</li>}
    </ol>
  );
}

type Props = {
  fleet: Fleet;
  agent: Agent;
  pending: boolean;
  edit: () => void;
  act: (a: Agent, action: Action, text?: string, done?: () => void) => void;
};

export function Detail({ fleet, agent: a, pending, edit, act }: Props) {
  const t = useText();
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const offline = a.status === "stopped" || a.status === "failed";
  const busy = a.status === "busy";
  const active = a.status === "running" || busy;
  const events = a.events ?? [];
  const services = useServices();
  const visible = (name: string) => services.some((s) => s.name === name && (s.standing === "open" || s.standing === "apart"));
  const worker = a.assignedNode || (a.node !== "auto" && a.node !== "local" ? a.node : undefined);
  const link = "text-sm font-medium text-brand-ink underline-offset-4 hover:underline";
  return (
    <article className="grid min-w-0 gap-4">
      <section className="grid min-w-0 gap-4 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="text-lg font-semibold wrap-anywhere">{a.name}</h2>
            <State agent={a} />
          </div>
          <div className="flex flex-wrap gap-2">
            {offline ? (
              <>
                <Button size="sm" disabled={pending} onClick={() => act(a, "start")}>
                  <Play />
                  {t("启动", "Start")}
                </Button>
                <Button size="sm" disabled={pending} variant="outline" onClick={edit}>
                  <Pencil />
                  {t("编辑", "Edit")}
                </Button>
                <Button size="sm" disabled={pending} variant="destructive" onClick={() => act(a, "delete")}>
                  <Trash2 />
                  {t("删除", "Delete")}
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" disabled={pending || !active} onClick={() => act(a, "restart")}>
                  <RotateCw />
                  {t("重启", "Restart")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={pending || a.status === "stopping" || !a.pid}
                  onClick={() => act(a, "stop")}
                >
                  <Square />
                  {t("停止", "Stop")}
                </Button>
              </>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 wrap-anywhere [&_dt]:text-muted-foreground">
          <dt>Agent ID</dt>
          <dd className="select-all font-mono text-xs">{a.id}</dd>
          <dt>{t("模型", "Model")}</dt>
          <dd>{a.model}</dd>
          <dt>{t("调度目标", "Placement")}</dt>
          <dd>{destination(t, a.node)}</dd>
          {a.node && a.assignedNode && (
            <>
              <dt>{offline ? t("上次执行节点", "Last worker") : t("执行节点", "Worker")}</dt>
              <dd>{a.assignedNode}</dd>
            </>
          )}
          <dt>{t("执行环境", "Environment")}</dt>
          <dd>{a.template ? t("Atoll 沙箱 · ", "Atoll sandbox · ") + a.template : t("只读工作目录", "Read-only workspace")}</dd>
          {a.sandboxId && (
            <>
              <dt>{offline ? t("上次沙箱 ID", "Last sandbox ID") : t("沙箱 ID", "Sandbox ID")}</dt>
              <dd>{a.sandboxId}</dd>
            </>
          )}
          <dt>{a.node && !a.template ? t("节点相对路径", "Worker-relative path") : t("工作目录", "Workspace")}</dt>
          <dd>{a.workspace}</dd>
          {a.pid > 0 && (
            <>
              <dt>{t("进程", "Process")}</dt>
              <dd>
                PID {a.pid}
                {a.startedAt && t(" · 启动于 ", " · Started at ") + new Date(a.startedAt).toLocaleString(document.documentElement.lang, { hour12: false })}
              </dd>
            </>
          )}
          {a.session && a.session !== a.sandboxId && (
            <>
              <dt>{t("会话", "Session")}</dt>
              <dd>{a.session}</dd>
            </>
          )}
        </dl>
        <div className="flex flex-wrap gap-x-4 gap-y-2 empty:hidden">
          {a.model.startsWith("weir/") && visible("weir") && (
            <a href={"#/weir/routes?lookup=" + encodeURIComponent(a.model.slice(5))} className={link}>{t("查找模型路由", "Find model route")}</a>
          )}
          {worker && visible("crew") && (
            <a href={"#/crew?node=" + encodeURIComponent(worker)} className={link}>{t("查看执行器", "View worker")}</a>
          )}
          {a.sandboxId && visible("atoll") && (
            <a href={"#/atoll?lease=" + encodeURIComponent(a.sandboxId)} className={link}>{t("查看沙箱租约", "View lease")}</a>
          )}
          {a.sandboxId && !offline && visible("isle") && (
            <a href={"#/isle?lease=" + encodeURIComponent(a.sandboxId)} className={link}>{t("查看容器指标", "View container metrics")}</a>
          )}
        </div>
      </section>
      <Resources agent={a} offline={offline} />
      {fleet.berth && visible("berth") && <Plugins machine={a.berthMachineId} berth={fleet.berth} signedIn={fleet.berthSignedIn()} />}
      <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-1">
          <Button variant={!all ? "secondary" : "quiet"} size="sm" aria-pressed={!all} onClick={() => setAll(false)}>
            {t("任务对话", "Conversation")}
          </Button>
          <Button variant={all ? "secondary" : "quiet"} size="sm" aria-pressed={all} onClick={() => setAll(true)}>
            {t("全部事件", "All events")}
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">{t("最新在前", "Newest first")}</span>
        </div>
        {!all && active && (
          <form
            className="mt-4 flex flex-wrap items-end justify-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim() && !busy && !pending) act(a, "prompt", text.trim(), () => setText(""));
            }}
          >
            <Textarea
              className="max-h-50 flex-[1_1_250px]"
              aria-label={t("任务内容", "Task")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={busy ? t("正在执行任务…", "Running task…") : t("输入任务内容…", "Describe a task…")}
              disabled={pending}
            />
            {!busy && (
              <Button type="submit" disabled={!text.trim() || pending}>
                <Send />
                {t("发送任务", "Send task")}
              </Button>
            )}
          </form>
        )}
        {busy && (
          <Button className="mt-3" variant="destructive" disabled={pending} onClick={() => act(a, "abort")}>
            <CircleStop />
            {t("取消任务", "Cancel task")}
          </Button>
        )}
        <Events events={all ? events : events.filter((e) => /message|failed|error|aborted|run.completed|^(approval|berth)\./.test(e.type))} />
      </section>
    </article>
  );
}
