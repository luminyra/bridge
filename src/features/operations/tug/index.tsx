import { StatusPill } from "@luminyra/console/cells";
import { BarList } from "@luminyra/console/charts/bar-list";
import { Filters, TextFilter } from "@luminyra/console/filters";
import { time, when } from "@luminyra/console/lib/format";
import { List, Section } from "@luminyra/console/section";
import { Segmented } from "@luminyra/console/segmented";
import { useLocation } from "@tanstack/react-router";
import { ChevronRight, Network } from "lucide-react";
import { useState } from "react";

import { useServices } from "@/context/services";
import { operation } from "../operation";
import { dependents, matching, snapshot, type Snapshot, type State } from "./model";

export const tug = operation("tug", {
  load: async (api) => snapshot.parse(await api<unknown>("/api/tug")),
  figures: (data, zh) => {
    const running = data.services.filter((s) => s.pid > 0).length;
    return [
      { label: zh ? "运行中" : "Running", value: running },
      { label: zh ? "已停止" : "Stopped", value: data.services.length - running, tone: running < data.services.length ? "warn" : undefined },
      { label: zh ? "采集时间" : "Observed", value: when(data.observedAt) },
    ];
  },
  View: Processes,
});

function Processes({ data, zh }: { data: Snapshot; zh: boolean }) {
  const [search, setSearch] = useState<string>();
  const [state, setState] = useState<State>("all");
  const [dependency, selectDependency] = useState<string>();
  const target = useLocation({ select: (l) => new URLSearchParams(l.searchStr).get("service") });
  const rows = matching(data, state, search ?? "").filter(s => target ? s.name === target : !dependency || s.after.includes(dependency));
  const available = useServices().filter((s) => s.standing === "open" && s.name !== "tug");
  const downstream = dependents(data);
  const ranked = [...downstream].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const none = zh ? "无" : "None";
  const empty = data.services.length ? (zh ? "没有匹配的服务" : "No matching services") : (zh ? "快照中没有服务" : "No services in this snapshot");
  return (
    <div className="grid min-w-0 gap-5">
      {!target && ranked.length > 0 && <Section title={zh ? "启动依赖分布" : "Startup dependencies"} description={zh ? "按直接依赖方数量列出快照中被依赖最多的前 6 项。占比以快照中的全部直接依赖关系为基数。选择一项可查看依赖它的服务。" : "Up to six dependencies ranked by direct dependents. Shares use all direct dependencies in the snapshot. Select one to see the services that depend on it."}>
        <BarList label={zh ? "按直接依赖方数量排行" : "Dependencies by number of dependents"} format={String} total={ranked.reduce((sum, [, names]) => sum + names.length, 0)} items={ranked.slice(0, 6).map(([key, names]) => ({
          key, name: key, label: <code>{key}</code>, value: names.length, color: "var(--chart-3)",
          onOpen: () => { setSearch(undefined); setState("all"); selectDependency(key); },
        }))} />
      </Section>}
      <Section
        flush
        title={zh ? "本机服务" : "Local services"}
        description={
          <>
            {zh ? "采集于 " : "Observed "}
            <time dateTime={data.observedAt}>{time(data.observedAt)}</time>
            {zh ? "。展开服务可查看启动顺序和依赖关系。" : ". Expand a service to see its startup dependencies."}
          </>
        }
        className="[&>:last-child]:gap-0"
      >
        {target && <p className="break-all px-4 py-3 text-sm">{target} · <a className="underline" href="#/tug">{zh ? "清除筛选" : "Clear filter"}</a></p>}
        {!target && dependency && <p className="px-4 pt-3 text-sm">{zh ? "启动前需要 " : "Starts after "}<code>{dependency}</code></p>}
        <Filters
          quick={
            <Segmented<State>
              size="sm"
              label={zh ? "进程状态" : "Process state"}
              items={[
                { value: "all", label: zh ? "全部" : "All" },
                { value: "running", label: zh ? "运行中" : "Running" },
                { value: "stopped", label: zh ? "已停止" : "Stopped" },
              ]}
              value={state}
              onChange={setState}
            />
          }
          search={<TextFilter search label={zh ? "搜索服务、PID 或地址" : "Search service, PID or address"} value={search} onChange={setSearch} />}
          active={!!search || state !== "all" || (!target && !!dependency)}
          onClear={() => {
            setSearch(undefined);
            setState("all");
            selectDependency(undefined);
          }}
        />
        <List empty={!rows.length && empty}>
          {rows.map(({ name, pid, address, after }) => (
            <li key={name}>
              <details className="group">
                <summary className="flex min-w-0 cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5 [&::-webkit-details-marker]:hidden">
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-90" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate font-medium">{name}</strong>
                    {address && <span className="block truncate text-xs text-muted-foreground" title={address}>{address}</span>}
                  </span>
                  {!!pid && <span className="text-xs text-muted-foreground tabular-nums">PID {pid}</span>}
                  <StatusPill tone={pid ? "ok" : "off"}>{pid ? (zh ? "运行中" : "Running") : (zh ? "已停止" : "Stopped")}</StatusPill>
                </summary>
                <dl className="grid gap-3 px-4 pb-4 text-sm sm:grid-cols-2 sm:pl-12">
                  <div>
                    <dt className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><Network aria-hidden="true" className="size-3.5" />{zh ? "启动前需要" : "Starts after"}</dt>
                    <dd className="wrap-anywhere">{after.join(", ") || none}</dd>
                  </div>
                  <div>
                    <dt className="mb-1 text-xs text-muted-foreground">{zh ? "依赖此服务" : "Required by"}</dt>
                    <dd className="wrap-anywhere">{downstream.get(name)?.join(", ") || none}</dd>
                  </div>
                </dl>
                {available.some((s) => s.name === name) && <a className="mb-4 ml-12 inline-block text-sm underline" href={`#/${name}`}>{zh ? "打开管理页面" : "Open console"} · {name}</a>}
              </details>
            </li>
          ))}
        </List>
      </Section>
    </div>
  );
}
