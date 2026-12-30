import { stateIcon } from "@luminyra/console/option-icons";
import { StatusPill, TitleCell } from "@luminyra/console/cells";
import { BarList } from "@luminyra/console/charts/bar-list";
import { StateBar } from "@luminyra/console/charts/state-bar";
import { CopyButton } from "@luminyra/console/copy-button";
import { EmptyState } from "@luminyra/console/empty-state";
import { Filters, PickFilter, TextFilter } from "@luminyra/console/filters";
import { Figure, Figures, List, ListItem, Section } from "@luminyra/console/section";
import { When } from "@luminyra/console/when";
import { useLocation } from "@tanstack/react-router";
import { ArrowRight, CircleDashed, Clock, Radio, Server, TimerOff, Zap } from "lucide-react";
import { useState } from "react";

import { useByName } from "@/context/services";
import { operation } from "../operation";
import { type Crew, crewFigures, type Tide, tideFigures, triggers, stateLabel, triggerLabel } from "./model";

function Local({ zh }: { zh: boolean }) {
  return <EmptyState icon={Server}>{zh ? "此智能体工作台实例仅在本机运行。配置远程执行器后可查看调度数据。" : "This Fleet instance runs locally. Configure remote workers to see scheduling data."}</EmptyState>;
}

function Identifier({ id }: { id: string }) {
  return <span className="flex min-w-0 items-center gap-1"><code className="truncate text-xs" title={id}>{id}</code><CopyButton compact value={id} /></span>;
}

// Parse the literal ID rather than allowing a numeric ID to be coerced.
function useTarget(key: string) {
  return useLocation({ select: (location) => new URLSearchParams(location.searchStr).get(key) });
}

function Target({ label, target, clear }: { label: string; target: string; clear: string }) {
  const path = useLocation({ select: (location) => location.pathname });
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <span className="min-w-0 break-all">{label} · {target}</span>
      <a href={`#${path}`} className="underline">{clear}</a>
    </p>
  );
}

function CrewView({ data, zh }: { data: Crew; zh: boolean }) {
  const [query, search] = useState<string>();
  const [status, filter] = useState<string>();
  const node = useTarget("node");
  const command = useTarget("command");
  const tide = useByName("tide")?.standing === "open";
  if (!data.enabled) return <Local zh={zh} />;
  const needle = query?.toLowerCase() ?? "";
  const sessions = data.executors.filter((e) => (!node || e.id === node) && e.id.toLowerCase().includes(needle));
  const commands = data.commands.filter((c) => (!node || c.executor === node) && (!command || c.id === command) && (!status || c.state === status) && [c.id, c.executor].some((v) => v.toLowerCase().includes(needle)));
  const noMatches = zh ? "没有匹配项" : "No matches";
  return (
    <div className="flex flex-col gap-5">
      <Figures columns={3}>{crewFigures(data, zh).map((item) => <Figure key={item.label} label={item.label} value={item.value} />)}</Figures>
      {(node || command) && <Target label={node ? (zh ? "执行器" : "Executor") : (zh ? "命令" : "Command")} target={node || command!} clear={zh ? "清除筛选" : "Clear filter"} />}
      <Section flush title={zh ? "执行器会话" : "Executor sessions"} action={
        <TextFilter search label={zh ? "搜索执行器或命令标识" : "Search executor or command ID"} value={query} onChange={search} />
      }>
        {sessions.length > 0 && <div className="px-4 py-3 sm:px-5"><StateBar label={zh ? "执行器会话分布" : "Executor session distribution"} parts={[
          { key: "online", label: zh ? "在线接单" : "Online, not draining", tone: "ok", count: sessions.filter(e => e.online && !e.draining).length },
          { key: "draining", label: zh ? "排空中" : "Draining", tone: "warn", count: sessions.filter(e => e.online && e.draining).length },
          { key: "offline", label: zh ? "离线" : "Offline", tone: "off", count: sessions.filter(e => !e.online).length },
        ]} /></div>}
        <List empty={!sessions.length && (query || node ? noMatches : zh ? "暂无执行器" : "No executors")}>
          {sessions.map((e) => (
            <ListItem key={e.id}>
              <TitleCell icon={Server} title={e.id} sub={e.generation ? (zh ? `会话代次 ${e.generation}` : `Generation ${e.generation}`) : (zh ? "尚未连接" : "Never connected")} />
              <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 text-xs">
                {e.seen && <span>{zh ? "最近请求" : "Last request"} · <When value={e.seen} ago /></span>}
                <StatusPill tone={!e.online ? "off" : e.draining ? "warn" : "ok"}>
                  {!e.online ? (zh ? "离线" : "Offline") : e.draining ? (zh ? "排空中" : "Draining") : (zh ? "在线" : "Online")}
                </StatusPill>
              </div>
            </ListItem>
          ))}
        </List>
      </Section>
      <Section flush title={zh ? "未完成命令" : "Outstanding commands"}
        description={data.more ? (zh ? "仅显示最早的 200 条命令，筛选范围限于这些记录。" : "Filters apply to the oldest 200 outstanding commands shown here.") : undefined}
        action={<PickFilter icon={<CircleDashed />} label={zh ? "命令状态" : "Command state"} value={status} onChange={filter}
          items={["queued", "delivered", "running", "unknown"].map((value) => ({ value, icon: stateIcon(value), label: stateLabel(value, zh) }))} />}>
        <List empty={!commands.length && (query || status || node || command ? noMatches : zh ? "没有未完成的命令" : "No outstanding commands")}>
          {commands.map((c) => (
            <ListItem key={c.id} className="flex-wrap">
              <div className="min-w-0">
                <Identifier id={c.id} />
                <p className="text-xs wrap-anywhere text-muted-foreground">
                  {c.executor} · {zh ? `投递 ${c.delivery} 次 · 执行 ${c.attempts} 次` : `Deliveries ${c.delivery} · Attempts ${c.attempts}`}
                </p>
              </div>
              <div className="flex items-center gap-5 text-xs">
                {tide && <a className="underline" href={`#/tide?process=${encodeURIComponent(c.id)}`}>{zh ? "查看流程" : "View process"}</a>}
                <When value={c.updated} />
                <StatusPill tone={c.state === "unknown" ? "warn" : "info"}>{stateLabel(c.state, zh)}</StatusPill>
              </div>
            </ListItem>
          ))}
        </List>
      </Section>
    </div>
  );
}

function TideView({ data, zh }: { data: Tide; zh: boolean }) {
  const [query, search] = useState<string>();
  const [source, filter] = useState<string>();
  const process = useTarget("process");
  const crew = useByName("crew")?.standing === "open";
  if (!data.enabled) return <Local zh={zh} />;
  const needle = query?.toLowerCase() ?? "";
  const matching = data.transitions.filter((r) => (!process || r.id === process) && [r.id, r.kind, r.event].some((v) => v.toLowerCase().includes(needle)));
  const rows = matching.filter(r => !source || r.trigger === source);
  const byTrigger = new Map<string, number>();
  for (const row of matching) byTrigger.set(row.trigger, (byTrigger.get(row.trigger) ?? 0) + 1);
  return (
    <div className="flex flex-col gap-5">
      <Figures columns={3}>{tideFigures(data, zh).map((item) => <Figure key={item.label} label={item.label} value={item.value} />)}</Figures>
      {process && <Target label={zh ? "流程" : "Process"} target={process} clear={zh ? "清除筛选" : "Clear filter"} />}
      {matching.length > 0 && <Section title={zh ? "触发方式分布" : "Transition triggers"} description={zh ? "统计本次启动以来最近 100 条记录中符合搜索条件的状态变更。选择触发方式可筛选下方明细。" : "Matching transitions among the last 100 records since startup. Select a trigger to filter the list below."}>
        <BarList label={zh ? "按触发方式统计变更次数" : "Transitions by trigger"} format={String} items={[...byTrigger].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([key, value]) => ({
          key, name: key, value, label: triggerLabel(key, zh), color: key === "signal" ? "var(--chart-1)" : key === "deadline" ? "var(--chart-2)" : key === "lease-expiry" ? "var(--chart-3)" : "var(--chart-other)",
          onOpen: () => filter(key),
        }))} />
      </Section>}
      <Section flush title={zh ? "状态变更" : "Transitions"} description={zh ? "仅保留本次智能体工作台启动以来最近 100 条已提交的变更，最新的排在前面。" : "The last 100 committed transitions observed since Fleet started, newest first."}>
        <div>
          <Filters active={!!source || !!query} onClear={() => { search(undefined); filter(undefined); }}
            search={<TextFilter search label={zh ? "搜索流程标识、类型或事件" : "Search process ID, kind or event"} value={query} onChange={search} />}>
            <PickFilter icon={<Zap />} label={zh ? "触发方式" : "Trigger"} value={source} onChange={filter}
              items={Object.keys(triggers).map((value) => ({ value, icon: value === "signal" ? <Radio /> : value === "deadline" ? <Clock /> : <TimerOff />, label: triggerLabel(value, zh) }))} />
          </Filters>
          <List empty={!rows.length && (zh ? "暂无符合条件的状态变更" : "No matching transitions")}>
            {rows.map((r) => (
              <ListItem key={`${r.id}-${r.version}`} className="flex-wrap">
                <div className="min-w-0">
                  <Identifier id={r.id} />
                  <p className="text-xs text-muted-foreground">{r.kind} · v{r.version} · {r.event || (zh ? "创建" : "Created")}</p>
                </div>
                <div className="flex flex-col gap-1 sm:items-end">
                  {crew && r.kind.startsWith("crew:") && <a href={`#/crew?command=${encodeURIComponent(r.id)}`} className="text-xs underline">{zh ? "查询未完成命令" : "Find outstanding command"}</a>}
                  <span className="flex items-center gap-2">
                    {r.from && <>{stateLabel(r.from, zh)}<ArrowRight className="size-4 text-muted-foreground" aria-label={zh ? "变更为" : "to"} /></>}
                    <StatusPill tone={r.to === "failed" ? "bad" : r.trigger === "signal" ? "info" : "warn"}>{stateLabel(r.to, zh)}</StatusPill>
                  </span>
                  <span className="text-xs text-muted-foreground">{triggerLabel(r.trigger, zh)} · <When value={r.time} /></span>
                </div>
              </ListItem>
            ))}
          </List>
        </div>
      </Section>
    </div>
  );
}

export const crew = operation<Crew>("crew", { load: ({ api }) => api<Crew>("/api/crew"), figures: crewFigures, View: CrewView });
export const tide = operation<Tide>("tide", { load: ({ api }) => api<Tide>("/api/tide"), figures: tideFigures, View: TideView });
