import { Button } from "@luminyra/console/ui/button";
import { Textarea } from "@luminyra/console/ui/textarea";
import { CircleStop, Pencil, Play, RotateCw, Send, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { destination, type Action, type Agent, type Entry, type Fleet } from "./api";
import { Plugins } from "./plugins";
import { Resources } from "./resources";
import { State } from "./state";

const time = (at: string) => new Date(at).toLocaleTimeString("zh-CN", { hour12: false });
const labels: Record<string, string> = {
  ready: "会话就绪",
  "node.assigned": "已分配节点",
  "sandbox.creating": "正在申请沙箱",
  "sandbox.created": "已创建沙箱",
  "sandbox.released": "已受理沙箱释放",
  "sandbox.failed": "沙箱异常",
  error: "错误",
  "user.message": "你",
  "assistant.message": "Agent",
  "process.starting": "启动进程",
  "process.stopped": "进程已停止",
  "process.failed": "进程异常",
  "approval.pending": "等待插件审批",
  "approval.done": "审批通过 · 已返回工具结果",
  "approval.denied": "插件调用被拒绝",
  "approval.expired": "审批已过期",
  "approval.failed": "插件调用或结果读取失败",
  "approval.cancelled": "已停止等待审批",
  "approval.timeout": "等待审批超时",
  "tool.started": "调用工具",
  "tool.completed": "工具执行结束",
  "run.started": "开始任务",
  "run.completed": "任务完成",
  "run.aborted": "任务已取消",
  "run.failed": "任务失败",
};

function Events({ events }: { events: Entry[] }) {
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
                输入 {e.input ?? 0} · 输出 {e.output ?? 0} tokens
              </span>
            )}
            <time className="ml-auto tabular-nums" title={new Date(e.at).toLocaleString()}>
              {time(e.at)}
            </time>
          </div>
          {e.type === "node.assigned" && e.assignedNode && e.assignedNode !== e.text && (
            <span className="wrap-anywhere">节点 · {e.assignedNode}</span>
          )}
          {e.sandboxId && e.sandboxId !== e.text && <span className="wrap-anywhere">沙箱 · {e.sandboxId}</span>}
          {e.text && <p className="whitespace-pre-wrap wrap-anywhere">{e.text}</p>}
        </li>
      ))}
      {!events.length && <li className="py-6 text-center text-muted-foreground">暂无事件</li>}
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
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const offline = a.status === "stopped" || a.status === "failed";
  const busy = a.status === "busy";
  const active = a.status === "running" || busy;
  const events = a.events ?? [];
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
                  启动
                </Button>
                <Button size="sm" disabled={pending} variant="outline" onClick={edit}>
                  <Pencil />
                  编辑
                </Button>
                <Button size="sm" disabled={pending} variant="destructive" onClick={() => act(a, "delete")}>
                  <Trash2 />
                  删除
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" disabled={pending || !active} onClick={() => act(a, "restart")}>
                  <RotateCw />
                  重启
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={pending || a.status === "stopping" || !a.pid}
                  onClick={() => act(a, "stop")}
                >
                  <Square />
                  停止
                </Button>
              </>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 wrap-anywhere [&_dt]:text-muted-foreground">
          <dt>Agent ID</dt>
          <dd className="select-all font-mono text-xs">{a.id}</dd>
          <dt>模型</dt>
          <dd>{a.model}</dd>
          <dt>调度目标</dt>
          <dd>{destination(a.node)}</dd>
          {a.node && a.assignedNode && (
            <>
              <dt>{offline ? "上次执行节点" : "执行节点"}</dt>
              <dd>{a.assignedNode}</dd>
            </>
          )}
          <dt>执行环境</dt>
          <dd>{a.template ? "Atoll 沙箱 · " + a.template : "只读工作目录"}</dd>
          {a.sandboxId && (
            <>
              <dt>{offline ? "上次沙箱 ID" : "沙箱 ID"}</dt>
              <dd>{a.sandboxId}</dd>
            </>
          )}
          <dt>{a.node && !a.template ? "节点相对路径" : "工作目录"}</dt>
          <dd>{a.workspace}</dd>
          {a.pid > 0 && (
            <>
              <dt>进程</dt>
              <dd>
                PID {a.pid}
                {a.startedAt && " · 启动于 " + new Date(a.startedAt).toLocaleString("zh-CN", { hour12: false })}
              </dd>
            </>
          )}
          {a.session && a.session !== a.sandboxId && (
            <>
              <dt>会话</dt>
              <dd>{a.session}</dd>
            </>
          )}
        </dl>
      </section>
      <Resources agent={a} offline={offline} />
      {fleet.berth && <Plugins machine={a.berthMachineId} berth={fleet.berth} signedIn={fleet.berthSignedIn()} />}
      <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-1">
          <Button variant={!all ? "secondary" : "quiet"} size="sm" aria-pressed={!all} onClick={() => setAll(false)}>
            任务对话
          </Button>
          <Button variant={all ? "secondary" : "quiet"} size="sm" aria-pressed={all} onClick={() => setAll(true)}>
            全部事件
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">最新在前</span>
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
              aria-label="任务内容"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={busy ? "正在执行任务…" : "输入任务内容…"}
              disabled={pending}
            />
            {!busy && (
              <Button type="submit" disabled={!text.trim() || pending}>
                <Send />
                发送任务
              </Button>
            )}
          </form>
        )}
        {busy && (
          <Button className="mt-3" variant="destructive" disabled={pending} onClick={() => act(a, "abort")}>
            <CircleStop />
            取消任务
          </Button>
        )}
        <Events events={all ? events : events.filter((e) => /message|failed|error|aborted|run.completed|^approval\./.test(e.type))} />
      </section>
    </article>
  );
}
