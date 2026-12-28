import { StatusPill, TitleCell } from "@luminyra/console/cells";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { List, ListItem, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { When } from "@luminyra/console/when";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { Server } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { pageSize } from "./agent-page";
import type { Fleet, WorkerNode } from "./api";
import { nodeHref, NodeCommands } from "./node-scheduler";
import { State } from "./state";
import { useText } from "./text";
import { useFleetInfo } from "./use-fleet-info";

function Online({ node }: { node: WorkerNode }) {
  const t = useText();
  return <StatusPill tone={node.online ? "ok" : "warn"}>{node.online ? t("在线", "Online") : t("离线", "Offline")}</StatusPill>;
}

export function Nodes({ nodes }: { nodes: WorkerNode[] }) {
  const t = useText();
  return <Section flush title={t("远程执行节点", "Remote workers")} description={t("Fleet · 已配置的节点与当前容量。", "Fleet · configured workers and their current capacity.")}>
    <List empty={!nodes.length && t("未配置远程执行节点，此 Fleet 实例仅在本机运行。", "No remote workers configured. This Fleet instance runs locally.")}>
      {nodes.map(n => <ListItem key={n.id} className="flex-wrap"><a href={nodeHref(n.id)} className="min-w-0 grow hover:underline">
        <TitleCell icon={Server} title={n.id} sub={n.models?.join(" · ") || t("未上报模型", "No models reported")} /></a>
        <span className="text-xs tabular-nums text-muted-foreground">{t("已占用 / 容量", "Used / capacity")} · {n.online ? n.active + " / " + n.capacity : "—"}</span><Online node={n} />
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

function AssignedAgents({ fleet, node }: { fleet: Fleet; node: string }) {
  const t = useText(), [page, setPage] = useState(0);
  // Fleet's q is a full-text search over several fields. Only an exact
  // reported assignment on a candidate confirms its association to this node.
  const result = useQuery(fleet.agents(node, page * pageSize), fleet.client);
  const data = !result.isPlaceholderData && !result.error ? result.data : undefined;
  const rows = data?.items.filter(a => a.assignedNode === node) ?? [];
  const pages = data && Math.max(1, Math.ceil(data.total / pageSize));
  useEffect(() => { if (pages && page >= pages) setPage(pages - 1); }, [page, pages]);
  return <Section flush title={t("关联 Agent", "Assigned agents")} description={t("按 Fleet 上报的实际执行节点匹配；已停止的 Agent 展示上次分配。", "Matched by the worker reported by Fleet. Stopped agents retain their last assignment.")}>
    {result.error ? <ErrorAlert error={result.error} className="m-4" /> : <List loading={!data} empty={data && !rows.length && t("本页没有分配给此节点的 Agent。", "No agents on this page are assigned to this worker.")}>
      {rows.map(a => <ListItem key={a.id}><a href={"#/fleet/agents?agent=" + encodeURIComponent(a.id)} className="min-w-0 hover:underline"><TitleCell title={a.name} sub={a.model} /></a><State agent={a} /></ListItem>)}
    </List>}
    {pages && pages > 1 && <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 text-xs">
      <Button size="sm" variant="ghost" disabled={!page} onClick={() => setPage(n => n - 1)}>{t("上一页", "Previous")}</Button>
      <span>{t("候选结果", "Candidate results")} · {page + 1} / {pages}</span>
      <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => setPage(n => n + 1)}>{t("下一页", "Next")}</Button>
    </div>}
  </Section>;
}

export function FleetNodes({ fleet }: { fleet: Fleet }) {
  const t = useText(), info = useFleetInfo(fleet);
  const query = useLocation({ select: location => location.searchStr }), params = new URLSearchParams(query);
  const node = params.get("node"), command = params.get("command"), workers = info.data?.nodes ?? [];
  const selected = workers.find(n => n.id === node);
  return <>
    {node && <a href={command ? nodeHref(node) : "#/fleet/nodes"} className={moreLink}>{command ? t("返回节点", "Back to worker") : t("返回全部节点", "All workers")}</a>}
    <PageHeader title={command ? t("命令详情", "Command details") : node || t("执行节点", "Execution nodes")} titleClassName="wrap-anywhere" description={command ? t("执行节点 · ", "Worker · ") + (node || "—") : t("查看节点容量、实际分配及调度状态。", "Inspect worker capacity, assignments and scheduling status.")} />
    {info.error ? <ErrorAlert error={info.error} /> : !info.data ? <p role="status">{t("正在读取节点…", "Loading workers…")}</p> :
      !node && !command ? <Nodes nodes={workers} /> : !selected ? <p role="status">{t("此节点不在 Fleet 当前返回的节点列表中。", "This worker is not in Fleet’s current node list.")}</p> :
        <div className="grid min-w-0 gap-4">{!command && <><NodeInfo node={selected} /><AssignedAgents key={selected.id} fleet={fleet} node={selected.id} /></>}
          <NodeCommands node={selected.id} command={command} />
        </div>}
  </>;
}
