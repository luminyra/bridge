import { StatusPill, TitleCell } from "@luminyra/console/cells";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { List, ListItem, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { When } from "@luminyra/console/when";
import { Input } from "@luminyra/console/ui/input";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { Server } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { pageSize } from "./agent-page";
import { controlPlaneUnavailable, slots, type Fleet, type WorkerNode } from "./api";
import { ServerBatches } from "./server-batches";
import { BatchControls } from "./batch-controls";
import { nodeHref, NodeCommands } from "./node-scheduler";
import { State } from "./state";
import { useText } from "./text";
import { useFleetInfo } from "./use-fleet-info";

function Online({ node }: { node: WorkerNode }) {
  const t = useText();
  if (node.online && node.admission?.paused) return <StatusPill tone="warn">{t("已暂停调度", "Scheduling paused")}</StatusPill>;
  return <StatusPill tone={node.online ? "ok" : "warn"}>{node.online ? t("在线", "Online") : t("离线", "Offline")}</StatusPill>;
}

export function Nodes({ nodes }: { nodes: WorkerNode[] }) {
  const t = useText();
  const online = nodes.filter(n => n.online);
  const shared = online.filter(n => n.shared);
  const runs = shared.every(n => n.maxRuns) ? shared.reduce((sum, n) => sum + (n.maxRuns ?? 0), 0) : "—";
  return <Section flush title={t("远程执行节点", "Remote workers")} description={t("Fleet · 已配置的节点与当前容量。", "Fleet · configured workers and their current capacity.")}>
    {nodes.length > 0 && <p className="px-4 pb-2 text-sm text-muted-foreground">{t("在线节点", "Online workers")} {online.length} / {nodes.length} · {t("可用名额", "Available slots")} {online.reduce((sum, n) => sum + slots(n), 0)}
      {shared.length > 0 && <> · {t("在线共享节点任务并发上限", "Online shared run concurrency")} {runs}</>}
      {online.some(n => n.admission) && <> · {t("在线已暂停", "Online paused")} {online.filter(n => n.admission?.paused).length}</>}
    </p>}
    <List empty={!nodes.length && t("未配置远程执行节点，此 Fleet 实例仅在本机运行。", "No remote workers configured. This Fleet instance runs locally.")}>
      {nodes.map(n => <ListItem key={n.id} className="flex-wrap"><a href={nodeHref(n.id)} className="min-w-0 grow hover:underline">
        <TitleCell icon={Server} title={n.id} sub={n.models?.join(" · ") || t("未上报模型", "No models reported")} /></a>
        <span className="text-xs tabular-nums text-muted-foreground">{t("已占用 / 容量", "Used / capacity")} · {n.online ? n.active + " / " + n.capacity : "—"}{n.online && n.admission && <> · {t("可用", "Free")} {slots(n)} · {t("启动中", "Starting")} {n.admission.starting}</>}</span><Online node={n} />
      </ListItem>)}
    </List>
  </Section>;
}

function NodeInfo({ node: n }: { node: WorkerNode }) {
  const t = useText();
  const facts: [string, ReactNode][] = [
    [t("已占用 / 容量", "Used / capacity"), n.online ? n.active + " / " + n.capacity : "—"],
    [t("上次心跳", "Last heartbeat"), <When value={n.lastSeen?.startsWith("0001-") ? undefined : n.lastSeen} />],
    [t("支持的模型", "Supported models"), n.models?.join(" · ") || "—"],
    [t("沙箱模板", "Sandbox templates"), n.templates?.join(" · ") || "—"],
  ];
  return <Section title={t("节点容量与配置", "Worker capacity and configuration")} action={<Online node={n} />}>
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{facts.map(([label, value]) => <div className="min-w-0" key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-medium wrap-anywhere">{value}</dd></div>)}</dl>
    {n.online && n.capacity > 0 && <meter className="h-2 w-full" aria-label={t("节点占用", "Worker load")} min={0} max={n.capacity} value={Math.min(n.capacity, n.active)} />}
  </Section>;
}

function Admission({ fleet, node, state, disabled }: { fleet: Fleet; node: WorkerNode; state: NonNullable<WorkerNode["admission"]>; disabled: boolean }) {
  const t = useText(), [value, setValue] = useState("");
  const limit = Number(value);
  const change = useMutation({
    mutationFn: (action: "pause" | "resume" | "limit" | "reset") =>
      fleet.request("nodes/" + encodeURIComponent(node.id) + "/" + action, "POST", action === "limit" ? { limit } : {}),
    onSuccess: () => setValue(""),
    onSettled: () => fleet.client.invalidateQueries(),
  }, fleet.client);
  const facts = [
    [t("执行模式", "Runtime"), !node.online ? "—" : node.shared ? t("共享", "Shared") : t("独立进程", "Subprocess")],
    [t("任务并发上限", "Run concurrency"), node.maxRuns || "—"],
    [t("可用名额", "Available slots"), slots(node)],
    [t("启动中", "Starting"), state.starting],
    [t("启动失败", "Failed starts"), state.failures],
    [t("其中超时", "Of which timed out"), state.timeouts],
  ] as const;
  return <Section title={t("调度控制", "Scheduling controls")} description={t("暂停和限额只影响新分配，包括固定节点。已启动和启动中的 Agent 不受影响。共享任务并发由 Worker 的 -max-runs 设置。", "Pauses and limits affect new placements, including pinned agents. Running and starting agents continue. Worker -max-runs sets shared run concurrency.") + (state.persistent ? t("Hub 重启后保留暂停和限额，计数清零。", " Pauses and limits survive hub restarts. Counters reset.") : t("Hub 重启后设置和计数清零。", " Settings and counters reset on hub restart."))}
    action={<Button size="sm" variant="outline" disabled={disabled || change.isPending} onClick={() => change.mutate(state.paused ? "resume" : "pause")}>{state.paused ? t("恢复调度", "Resume scheduling") : t("暂停调度", "Pause scheduling")}</Button>}>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{facts.map(([label, v]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-medium tabular-nums">{v}</dd></div>)}</dl>
    <form className="mt-4 flex flex-wrap items-center gap-2" onSubmit={e => {
      e.preventDefault();
      if (!change.isPending && node.online && Number.isInteger(limit) && limit >= 1 && limit <= node.capacity) change.mutate("limit");
    }}>
      <label className="flex items-center gap-2 text-sm">{t("容量上限", "Capacity limit")}
        <Input className="w-28" type="number" required min={1} max={node.capacity} placeholder={String(state.limit || node.capacity || "—")} value={value} disabled={disabled || change.isPending || !node.online} onChange={e => setValue(e.target.value)} />
      </label>
      <Button size="sm" type="submit" disabled={disabled || change.isPending || !node.online || !Number.isInteger(limit) || limit < 1 || limit > node.capacity}>{t("应用上限", "Apply limit")}</Button>
      <Button type="button" size="sm" variant="outline" disabled={disabled || change.isPending || !state.limit} onClick={() => change.mutate("reset")}>{t("恢复默认容量", "Reset capacity")}</Button>
      <span className="text-xs text-muted-foreground">{state.limit ? t("当前上限 ", "Current limit ") + state.limit : t("跟随节点容量", "Using worker capacity")}</span>
    </form>
    {change.error && <ErrorAlert error={change.error} />}
  </Section>;
}

function AssignedAgents({ fleet, node, exact, batches, disabled }: { fleet: Fleet; node: string; exact: boolean; batches: boolean; disabled: boolean }) {
  const t = useText(), [page, setPage] = useState(0);
  // Fleet's q is a full-text search over several fields. Only an exact
  // reported assignment on a candidate confirms its association to this node.
  const result = useQuery(fleet.agents(exact ? "" : node, page * pageSize, pageSize, 2500, "", exact ? node : ""), fleet.client);
  const data = !result.isPlaceholderData && !result.error ? result.data : undefined;
  const rows = data?.items.filter(a => a.assignedNode === node) ?? [];
  const pages = data && Math.max(1, Math.ceil(data.total / pageSize));
  useEffect(() => { if (pages && page >= pages) setPage(pages - 1); }, [page, pages]);
  return <Section flush title={t("关联 Agent", "Assigned agents")} description={t("按 Fleet 上报的实际执行节点匹配；已停止的 Agent 展示上次分配。", "Matched by the worker reported by Fleet. Stopped agents retain their last assignment.")}>
    {batches
      ? <ServerBatches key={node + "/" + page} fleet={fleet} rows={rows} disabled={disabled || !data} assignedNode={node} />
      : <fieldset disabled={disabled} className="min-w-0"><BatchControls fleet={fleet} rows={result.error ? [] : rows} scope={node + "/" + page} stopOnly /></fieldset>}
    {result.error ? <ErrorAlert error={result.error} className="m-4" /> : <List loading={!data} empty={data && !rows.length && t("本页没有分配给此节点的 Agent。", "No agents on this page are assigned to this worker.")}>
      {rows.map(a => <ListItem key={a.id}><a href={"#/fleet/agents?agent=" + encodeURIComponent(a.id)} className="min-w-0 hover:underline"><TitleCell title={a.name} sub={a.model} /></a><State agent={a} /></ListItem>)}
    </List>}
    {pages && pages > 1 && <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 text-xs">
      <Button size="sm" variant="ghost" disabled={!page} onClick={() => setPage(n => n - 1)}>{t("上一页", "Previous")}</Button>
      <span>{exact ? t("分配结果", "Assignments") : t("候选结果", "Candidate results")} · {page + 1} / {pages}</span>
      <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => setPage(n => n + 1)}>{t("下一页", "Next")}</Button>
    </div>}
  </Section>;
}

export function FleetNodes({ fleet }: { fleet: Fleet }) {
  const t = useText(), info = useFleetInfo(fleet);
  const query = useLocation({ select: location => location.searchStr }), params = new URLSearchParams(query);
  const node = params.get("node"), command = params.get("command"), workers = info.data?.nodes ?? [];
  const selected = workers.find(n => n.id === node);
  const writesDisabled = !info.data || !!info.error || controlPlaneUnavailable(info.data);
  const controlPlaneLost = controlPlaneUnavailable(info.data);
  return <>
    {node && <a href={command ? nodeHref(node) : "#/fleet/nodes"} className={moreLink}>{command ? t("返回节点", "Back to worker") : t("返回全部节点", "All workers")}</a>}
    <PageHeader title={command ? t("命令详情", "Command details") : node || t("执行节点", "Execution nodes")} titleClassName="wrap-anywhere" description={command ? t("执行节点 · ", "Worker · ") + (node || "—") : t("查看节点容量、实际分配及调度状态。", "Inspect worker capacity, assignments and scheduling status.")} />
    {info.error ? <ErrorAlert error={info.error} /> : !info.data ? <p role="status">{t("正在读取节点…", "Loading workers…")}</p> :
      !node && !command ? <Nodes nodes={workers} /> : !selected ? <p role="status">{t("此节点不在 Fleet 当前返回的节点列表中。", "This worker is not in Fleet’s current node list.")}</p> :
        <div className="grid min-w-0 gap-4">{controlPlaneLost && <p role="status" className="rounded-md border border-warning bg-warning/10 px-3 py-2 text-sm text-warning-foreground">{t("控制面不可用，节点仍可读取，但调度写入已暂停。", "The control plane is unavailable. Worker state remains readable, but scheduling writes are paused.")}</p>}{!command && <><NodeInfo node={selected} />{selected.admission && <Admission key={selected.id} fleet={fleet} node={selected} state={selected.admission} disabled={writesDisabled} />}<AssignedAgents batches={!!info.data.batches} exact={!!selected.admission} key={selected.id} fleet={fleet} node={selected.id} disabled={writesDisabled} /></>}
          <NodeCommands node={selected.id} command={command} />
        </div>}
  </>;
}
