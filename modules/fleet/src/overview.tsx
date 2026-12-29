import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { Figure, Figures, Section } from "@luminyra/console/section";
import { StateBar } from "@luminyra/console/charts/state-bar";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Activity, Bot, CircleAlert, CircleCheck, Cpu, MemoryStick, RefreshCw, Server, Layers } from "lucide-react";
import type { ReactNode } from "react";
import type { AgentPage } from "./agent-page";
import { controlPlaneUnavailable, slots, type Fleet, type WorkerNode } from "./api";
import { MiB } from "./resources";
import { useText } from "./text";
import { useFleetInfo } from "./use-fleet-info";

type Summary = AgentPage["summary"];
const nodeLink = (id: string) => "#/fleet/nodes?node=" + encodeURIComponent(id);
const emptyStyle = "text-sm text-muted-foreground";

function Entry({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <li className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
    <div className="min-w-0"><strong className="text-sm font-medium wrap-anywhere">{title}</strong>
      {description && <p className="text-xs text-muted-foreground wrap-anywhere">{description}</p>}
    </div>{children}
  </li>;
}

function Attention({ summary, nodes }: { summary?: Summary; nodes?: WorkerNode[] }) {
  const t = useText();
  const offline = nodes?.filter(n => !n.online) ?? [];
  const failures = summary ? [...new Set(summary.failedNames)] : [];
  return <Section title={t("需要处理", "Needs attention")}>
    {((summary?.failed ?? 0) > 0 || offline.length > 0) && <ul className="divide-y">
      {failures.map(name => <Entry key={name} title={name} description={t("Agent 异常", "Failed agent")}>
        <a href={"#/fleet/agents?status=failed&q=" + encodeURIComponent(name)} className={moreLink}>{t("查找 Agent", "Find agent")}</a>
      </Entry>)}
      {summary && summary.failed > failures.length && <li className="py-2 text-sm">
        <a className={moreLink} href="#/fleet/agents?status=failed">{t("查看全部异常 Agent", "Find all failed agents")} ({summary.failed})</a>
      </li>}
      {offline.slice(0, 3).map(n => <Entry key={"node:" + n.id} title={n.id} description={t("执行节点离线", "Worker offline")}>
        <a href={nodeLink(n.id)} className={moreLink}>{t("查看节点", "View node")}</a>
      </Entry>)}
      {offline.length > 3 && <li className="pt-2 text-sm"><a className={moreLink} href="#/fleet/nodes">{t("查看全部执行节点", "View all workers")} ({offline.length} {t("离线", "offline")})</a></li>}
    </ul>}
    {summary && nodes && !summary.failed && !offline.length && <p className="flex items-center gap-2 text-sm"><CircleCheck className="size-4 text-success" />{t("当前没有异常 Agent 或离线节点。", "No failed agents or offline workers.")}</p>}
    {!summary && <p className={emptyStyle}>{t("Agent 状态待确认。", "Agent status is unconfirmed.")}</p>}
    {!nodes && <p className={emptyStyle}>{t("节点状态待确认。", "Worker status is unconfirmed.")}</p>}
  </Section>;
}

function ActivityChart({ data }: { data: Summary }) {
  const t = useText();
  const title = t("Agent 运行分布", "Agent activity");
  return <Section title={title} description={t("当前 Fleet 实例的全部 Agent。", "All agents in this Fleet instance.")}>
    {data.total ? <StateBar label={title} parts={[
      { key: "busy", label: t("执行任务中", "Running a task"), count: data.busy, tone: "info", icon: Activity },
      { key: "other", label: t("其他在线", "Other online"), count: data.online - data.busy, tone: "ok" },
      { key: "offline", label: t("离线", "Offline"), count: data.total - data.online, tone: "off" },
    ]} /> : <p className={emptyStyle}>{t("尚未登记 Agent。", "No agents have been registered.")}</p>}
    <a href="#/fleet/agents" className={moreLink}>{t("查看全部 Agent", "View all agents")}</a>
  </Section>;
}

function Resources({ data }: { data: Summary }) {
  const t = useText();
  const processes = data.processSamples === data.online, containers = data.containerSamples === data.containers;
  return <Section title={t("资源汇总", "Resource totals")} description={t("来自当前在线 Agent 的最近采样。", "Recent samples from agents currently online.")}>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Figure icon={Cpu} label={t("进程树 CPU", "Process tree CPU")} value={processes ? data.processCpu.toFixed(1) + "%" : "—"} />
      <Figure icon={MemoryStick} label={t("进程树 RSS", "Process tree RSS")} value={processes ? (data.processRss / MiB).toFixed(1) + " MiB" : "—"} />
      {data.containers > 0 && <>
        <Figure icon={Cpu} label={t("容器 CPU", "Container CPU")} value={containers && !data.containerCpuPending ? data.containerCpu.toFixed(1) + "%" : "—"} />
        <Figure icon={MemoryStick} label={t("容器工作集", "Container working set")} value={containers ? (data.containerMemory / MiB).toFixed(1) + " MiB" : "—"} />
      </>}
    </div>
    {!processes && <p className={emptyStyle}>{t("进程采样不完整", "Incomplete process samples")} ({data.processSamples}/{data.online})</p>}
    {!containers && <p className={emptyStyle}>{t("容器采样不完整", "Incomplete container samples")} ({data.containerSamples}/{data.containers})</p>}
    {containers && data.containerCpuPending && <p className={emptyStyle}>{t("正在等待下一次采样计算容器 CPU。", "Waiting for another sample to calculate container CPU usage.")}</p>}
  </Section>;
}

function ControlPlaneStatus({ info }: { info: ReturnType<typeof useFleetInfo> }) {
  const t = useText();
  const state = info.data?.controlPlane;
  if (!state) return <Section title={t("控制面", "Control plane")}><p className={emptyStyle}>{t("当前 Fleet 未上报控制面状态，按兼容模式显示。", "This Fleet does not report control-plane state. Showing compatibility mode.")}</p></Section>;
  const unavailable = controlPlaneUnavailable(info.data);
  const reason = state.reason === "lost coordinator lock"
    ? t("协调器锁已丢失", "Coordinator lock was lost")
    : t("控制面不可用", "Control plane unavailable");
  return <Section title={t("控制面", "Control plane")}>
    <div role="status" className={unavailable ? "flex items-start gap-2 text-sm text-warning-foreground" : "flex items-start gap-2 text-sm"}>
      {unavailable ? <CircleAlert className="mt-0.5 size-4 shrink-0" /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />}
      <div>
        <p className="font-medium">{unavailable ? reason : t("主控在线", "Control plane ready")}</p>
        <p className="text-muted-foreground">{unavailable
          ? t("Fleet 仍可读取有限状态，所有写入操作已暂停。", "Fleet can still show limited read-only state. All write operations are paused.")
          : t("当前实例持有调度协调权。", "This instance holds scheduler coordination.")}</p>
      </div>
    </div>
  </Section>;
}

export function FleetOverview({ fleet }: { fleet: Fleet }) {
  const t = useText();
  const agents = useQuery(fleet.agents("", 0, 1, 5000), fleet.client);
  const info = useFleetInfo(fleet);
  const data = agents.error ? undefined : agents.data?.summary;
  const nodes = info.error ? undefined : info.data ? info.data.nodes ?? [] : undefined;
  const online = nodes?.filter(n => n.online);
  return <>
    <PageHeader title={t("运行概览", "Operations overview")} description={t("先看需要处理的事项，再进入对应的 Agent 或执行节点。", "Review issues, then open the affected agent or worker.")} actions={<Button variant="outline" size="sm" disabled={agents.isFetching && info.isFetching} onClick={() => { void agents.refetch(); void info.refetch(); }}><RefreshCw />{t("刷新", "Refresh")}</Button>} />
    <div className="grid min-w-0 gap-5">
      <Figures>
        <Figure icon={Bot} label={t("已登记 Agent", "Registered agents")} value={data?.total ?? "—"} loading={agents.isPending} />
        <Figure icon={Activity} label={t("在线 Agent", "Agents online")} value={data?.online ?? "—"} loading={agents.isPending} sub={data && t(data.busy + " 个正在执行任务", data.busy + " running a task")} />
        <Figure icon={Server} label={t("在线节点", "Workers online")} value={nodes && online ? online.length + " / " + nodes.length : "—"} loading={info.isPending} />
        <Figure icon={Layers} label={t("在线节点空闲名额", "Available worker slots")} value={online?.reduce((n, w) => n + slots(w), 0) ?? "—"} loading={info.isPending} />
      </Figures>
      <ControlPlaneStatus info={info} />
      {agents.error && <ErrorAlert error={t("无法读取 Agent 摘要：", "Cannot read the agent summary. ") + agents.error.message} />}
      {info.error && <ErrorAlert error={t("无法读取执行节点：", "Cannot read workers. ") + info.error.message} />}
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Attention summary={data} nodes={nodes} />
        {data ? <ActivityChart data={data} /> : agents.isPending && <Skeleton className="h-28" />}
      </div>
      {nodes && <Section title={t("执行节点", "Workers")} action={<a className={moreLink} href="#/fleet/nodes">{t("查看全部", "View all")}</a>}>
        {nodes.length ? <ul className="divide-y">{nodes.slice(0,4).map(n => <Entry key={n.id} title={n.id} description={[n.admission?.paused ? t("已暂停接入", "Admission paused") : t(n.online ? "在线" : "离线", n.online ? "Online" : "Offline"), ...(n.models ?? [])].join(" · ")}>
          <a className={moreLink} href={nodeLink(n.id)}>{t("节点详情", "Node details")}</a>
        </Entry>)}</ul> : <p className={emptyStyle}>{t("未配置远程执行节点。Agent 仍可在本机运行。", "No remote workers configured. Agents can still run locally.")}</p>}
      </Section>}
      {data && <Resources data={data} />}
    </div>
  </>;
}
