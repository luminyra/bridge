import { StatusPill, type Tone } from "@luminyra/console/cells";
import { BarList } from "@luminyra/console/charts/bar-list";
import { StateBar } from "@luminyra/console/charts/state-bar";
import { CopyButton } from "@luminyra/console/copy-button";
import { HomeBody } from "@luminyra/console/embed";
import { EmptyState } from "@luminyra/console/empty-state";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Figure, Figures, List, ListItem, Section } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { useLocation } from "@tanstack/react-router";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Box, Cpu, MemoryStick, Network } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useByName } from "@/context/services";
import { useGo } from "@/hooks/use-go";
import { AtollClient } from "@luminyra/atoll";
import { sdkClient } from "@/lib/sdk";
import { type OperationContext, operation, operationFrame, polling } from "../operation";
import { Lifetime, Stop } from "./actions";
import { bytes, inventory, type Lease, sample, templates } from "./model";
import { Previews } from "./previews";

const statuses: Record<Lease["state"], [Tone, string, string]> = {
  queued: ["info", "排队中", "Queued"],
  starting: ["info", "启动中", "Starting"],
  running: ["ok", "运行中", "Running"],
  stopping: ["warn", "停止中", "Stopping"],
  ended: ["off", "已结束", "Ended"],
};
const reasons: Record<string, string> = {
  stopped: "主动结束", expired: "租约到期", failed: "运行失败", refused: "申请被拒绝", missing: "实例丢失",
  absent: "未找到实例", revoked: "授权已撤销", operator: "管理员结束", unreachable: "无法连接", network_unenforced: "网络策略未生效",
};

const useLeaseID = () => useLocation({ select: (l) => new URLSearchParams(l.searchStr).get("lease") ?? "" });
const scope = (limited: boolean, zh: boolean) => limited ? (zh ? "（部分）" : " (partial)") : "";
const partial = (zh: boolean) => zh
  ? "租约返回数量已达 100 条。仅统计本次返回的租约，部分运行中的沙箱可能未显示。"
  : "The 100-lease limit was reached. Counts cover only returned leases. Some running sandboxes may be missing.";
const running = (l: Lease) => l.state === "running";
const resources = (l: Pick<Lease, "cpu" | "memory_mib" | "disk_mib">, zh: boolean) =>
  `${l.cpu} CPU · ${bytes(l.memory_mib * 1024 ** 2)} ${zh ? "内存" : "RAM"}${l.disk_mib ? " · " + bytes(l.disk_mib * 1024 ** 2) + (zh ? " 磁盘" : " disk") : ""}`;

function leaseInventory({ probe, api }: OperationContext, client: AtollClient) {
  // Older servers can omit active_only. Keep the compatibility check in inventory.
  return inventory((path) => path === "/v1/leases"
    ? probe(path) ?? client.leases(undefined, AbortSignal.timeout(20_000))
    : api(path));
}

function useSandbox(context: OperationContext, summary: boolean, showTemplates = true) {
  const client = sdkClient(AtollClient, context.connection);
  const leases = useQuery({
    queryKey: ["operations", "atoll", "leases"], queryFn: () => leaseInventory(context, client), ...polling(summary),
  });
  const catalog = useQuery({
    queryKey: ["operations", "atoll", "templates"], ...polling(summary), enabled: showTemplates,
    queryFn: async () => templates.parse(await client.templates(AbortSignal.timeout(20_000))).templates,
  });
  return { leases, catalog, client };
}

function LoadState({ query, zh }: { query: UseQueryResult; zh: boolean }) {
  if (query.isPending) return <Skeleton className="m-4 h-24" />;
  if (!query.error) return null;
  return (
    <div className="m-4 grid gap-2">
      <ErrorAlert error={query.error} />
      <Button className="justify-self-start" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
        {zh ? "重试" : "Try again"}
      </Button>
    </div>
  );
}

export const atoll = operationFrame("atoll", {
  Home(context) {
    const { zh } = context;
    const { t } = useTranslation();
    const { leases, catalog } = useSandbox(context, true);
    const suffix = scope(!!leases.data?.limited, zh);
    const failed = [
      leases.error && (zh ? "无法读取租约" : "Could not read leases"),
      catalog.error && (zh ? "无法读取模板" : "Could not read templates"),
    ].filter(Boolean);
    return (
      <HomeBody
        loading={!failed.length && (leases.isPending || catalog.isPending)}
        warning={!!failed.length}
        pending={false}
        figures={[
          { label: (zh ? "运行中" : "Running") + suffix, value: leases.data?.boxes.filter(running).length ?? "—" },
          { label: (zh ? "等待启动" : "Pending") + suffix, value: leases.data?.boxes.filter((l) => l.state === "starting" || l.state === "queued").length ?? "—" },
          { label: zh ? "可用模板" : "Templates", value: catalog.data?.length ?? "—" },
        ]}
        count={failed.length}
        done={t("services.atoll.about")}
      >
        {failed.map((message) => <ListItem className="text-destructive" key={message}>{message}</ListItem>)}
      </HomeBody>
    );
  },
  View(context) {
    const { zh, refresh } = context;
    const id = useLeaseID();
    const { leases, catalog, client } = useSandbox(context, false, !id);
    const { boxes = [], limited } = leases.data ?? {};
    const offers = catalog.data ?? [];
    const isle = useByName("isle");
    const [search, setSearch] = useState("");
    const filtered = id ? boxes.filter((l) => l.id === id) : boxes.filter((l) => `${l.template} ${l.id}`.toLowerCase().includes(search.trim().toLowerCase()));
    const hint = zh ? "按模板或租约标识搜索" : "Find a template or lease ID";
    const actions = { client, refresh, zh };
    return (
      <div className="grid min-w-0 gap-5">
        {!id && <Section title={zh ? "可用模板" : "Available templates"} flush>
          <LoadState query={catalog} zh={zh} />
          {catalog.data && <List empty={!offers.length && (zh ? "当前身份没有可用模板。" : "No templates available to your account.")}>
            {offers.map((o) => (
              <ListItem key={o.name} className="py-3">
                <div className="grid min-w-0 gap-1 wrap-anywhere">
                  <div className="font-medium">{o.name} <span className="text-xs text-muted-foreground">v{o.version}</span></div>
                  <div className="text-xs text-muted-foreground">{resources(o, zh)} · {zh ? "默认" : "Default"} {o.default_ttl_seconds} s · {zh ? "上限" : "Max"} {o.max_ttl_seconds} s</div>
                  <div className="text-xs text-muted-foreground">
                    <Network className="mr-1 inline size-3.5" aria-hidden />
                    {o.public ? (zh ? "公网" : "Public Internet") : o.domains?.join(", ") || (zh ? "禁止外连" : "No egress")}
                    {o.previews && (zh ? " · 允许预览" : " · Previews enabled")}
                  </div>
                </div>
                <Lifetime source={o} disabled={!!catalog.error} {...actions} />
              </ListItem>
            ))}
          </List>}
        </Section>}
        {limited && <p role="status" className="text-sm text-muted-foreground">{partial(zh)}</p>}
        <Section
          title={zh ? "我的租约" : "My leases"}
          description={id || (zh ? "显示最近 100 条租约及可用的活跃租约。" : "The latest 100 leases and any additional active leases available to you.")}
          action={id ? <a className="text-sm text-brand-ink hover:underline" href="#/atoll" onClick={() => setSearch("")}>{zh ? "查看全部" : "View all"}</a> : <Input type="search" aria-label={hint} placeholder={hint} value={search} onChange={(e) => setSearch(e.target.value)} className="sm:w-56" />}
          flush
        >
          <LoadState query={leases} zh={zh} />
          {!id && !leases.error && filtered.length > 0 && <div className="px-4 py-3 sm:px-5">
            <StateBar label={zh ? "租约状态分布" : "Lease state distribution"} parts={(Object.keys(statuses) as Lease["state"][]).map(key => ({
              key, label: statuses[key][zh ? 1 : 2], tone: statuses[key][0], count: filtered.filter(l => l.state === key).length,
            }))}><p className="text-xs text-muted-foreground">{zh ? "当前列表中的租约" : "Leases in this list"} · {filtered.length}</p></StateBar>
          </div>}
          {leases.data && <List empty={!filtered.length && (id
            ? (zh ? "当前身份可见的租约中未找到此沙箱。" : "This sandbox is not in your visible leases.")
            : (zh ? "没有匹配的租约。" : "No matching leases."))}>
            {filtered.map((l) => {
              const [tone, cn, en] = statuses[l.state];
              return (
                <ListItem key={l.id} className="flex-wrap py-3">
                  <div className="grid min-w-0 gap-1 wrap-anywhere">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{l.template} · v{l.version}</span>
                      <StatusPill tone={tone}>{zh ? cn : en}</StatusPill>
                      {l.end_reason && <span className="text-xs text-muted-foreground">{zh ? reasons[l.end_reason] ?? l.end_reason : l.end_reason.replaceAll("_", " ")}</span>}
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground"><code>{l.id}</code><CopyButton compact value={l.id} /></div>
                    <div className="text-xs text-muted-foreground">
                      {resources(l, zh)} · {l.ended_at ? (zh ? "结束于" : "Ended") : (zh ? "到期于" : "Expires")} <When value={l.ended_at ?? l.expires_at} />
                    </div>
                  </div>
                  {l.state !== "ended" && l.state !== "stopping" && (
                    <div className="ml-auto flex items-center gap-1">
                      {running(l) && isle && (isle.standing === "open" || isle.standing === "apart") && (
                        <a href={"#/isle?lease=" + l.id} className="text-sm text-brand-ink hover:underline">{zh ? "容器指标" : "Metrics"}</a>
                      )}
                      {running(l) && <Lifetime source={l} disabled={!!leases.error} {...actions} />}
                      <Stop lease={l} disabled={!!leases.error} {...actions} />
                    </div>
                  )}
                  {running(l) && <div className="basis-full min-w-0"><Previews lease={l} {...actions} /></div>}
                </ListItem>
              );
            })}
          </List>}
        </Section>
      </div>
    );
  },
});

export const isle = operation("isle", {
  // Sampling every sandbox would make Docker do two reads per container on
  // every visit to the home page. Only sample the selected running lease.
  async load(context) {
    const { boxes, limited } = await leaseInventory(context, sdkClient(AtollClient, context.connection));
    return { boxes: boxes.filter(running), limited };
  },
  figures: ({ boxes, limited }, zh) => [
    { label: (zh ? "运行中" : "Running") + scope(limited, zh), value: boxes.length },
    { label: (zh ? "分配核数" : "CPU allocated") + scope(limited, zh), value: boxes.reduce((n, l) => n + l.cpu, 0) },
    { label: (zh ? "分配内存" : "RAM allocated") + scope(limited, zh), value: bytes(boxes.reduce((n, l) => n + l.memory_mib, 0) * 1024 ** 2) },
  ],
  View({ data: { boxes, limited }, connection, zh }) {
    const id = useLeaseID();
    const go = useGo();
    const atoll = useByName("atoll");
    const selected = id ? boxes.find((l) => l.id === id) : boxes[0];
    if (!selected) return (
      <EmptyState icon={Box}>
        {id ? (
          <>
            {zh ? "当前身份可见的沙箱中未找到此运行中租约。" : "This running lease is not in your visible sandboxes."}
            {" "}<a href="#/isle" className="text-brand-ink hover:underline">{zh ? "查看全部" : "View all"}</a>
          </>
        ) : limited ? partial(zh) : (zh ? "当前身份没有运行中的沙箱。" : "Your account has no running sandboxes.")}
      </EmptyState>
    );
    return (
      <div className="grid min-w-0 gap-5">
        <Section title={zh ? "工作容器" : "Work container"}
          description={(limited ? partial(zh) + " " : "") + (zh ? "每 10 秒采样一次。" : "Sampled every 10 seconds.")}
          action={atoll && (atoll.standing === "open" || atoll.standing === "apart") && (
            <a href={"#/atoll?lease=" + selected.id} className="text-sm text-brand-ink hover:underline">{zh ? "查看租约" : "View lease"}</a>
          )}>
          <div className="flex min-w-0 items-center gap-2">
            <SelectDropdown aria-label={zh ? "选择租约" : "Select lease"} className="min-w-0" value={selected.id} onChange={(next) => go("/isle?lease=" + encodeURIComponent(next))}
              items={boxes.map((l) => ({ value: l.id, icon: <Box />, label: `${l.template} · v${l.version} · ${l.id}` }))} />
            <CopyButton compact value={selected.id} />
          </div>
        </Section>
        <Reading id={selected.id} client={sdkClient(AtollClient, connection)} zh={zh} />
      </div>
    );
  },
});

function Reading({ id, client, zh }: { id: string; client: AtollClient; zh: boolean }) {
  const { data, error } = useQuery({
    queryKey: ["operations", "isle", "stats", id],
    queryFn: async () => sample.parse(await client.stats(id, AbortSignal.timeout(20_000))),
    refetchInterval: 10_000,
    retry: false,
    gcTime: 0,
  });
  if (error) return <ErrorAlert error={error} />;
  if (!data) return <p role="status">{zh ? "正在读取容器采样…" : "Reading container stats…"}</p>;
  return (
    <>
      <Figures>
        <Figure icon={Cpu} label="CPU" value={data.cpu === null ? "—" : data.cpu.toFixed(1) + "%"} sub={data.cpu === null ? (zh ? "等待第二次采样" : "Waiting for another sample") : (zh ? "100% 为单核" : "100% per core")} />
        <Figure icon={MemoryStick} label={zh ? "内存工作集" : "Working set"} value={bytes(data.memory)} sub={data.pids + (zh ? " 个进程" : " PIDs")} />
      </Figures>
      <Section title={zh ? "资源使用率" : "Resource usage"} action={<When value={data.at} />}>
        <Usage label="CPU" current={data.cpu} limit={data.cpuLimit * 100} unit={data.cpuLimit + (zh ? " 核" : " cores")} />
        <Usage label={zh ? "内存" : "Memory"} current={data.memory} limit={data.memoryLimit} unit={bytes(data.memoryLimit)} />
      </Section>
      <Section title={zh ? "块设备 I/O" : "Block I/O"} description={zh ? "此容器自启动以来累计读写的字节数及各自占比。" : "Bytes read and written since this container started, with each share of total I/O."}>
        <BarList label={zh ? "读写字节分布" : "Read and write bytes"} format={bytes} empty={zh ? "尚无块设备读写记录。" : "No block I/O recorded yet."} items={[
          { key: "read", name: "read", label: zh ? "累计读取" : "Bytes read", color: "var(--chart-1)", value: data.readBytes },
          { key: "write", name: "write", label: zh ? "累计写入" : "Bytes written", color: "var(--chart-3)", value: data.writeBytes },
        ].sort((a, b) => b.value - a.value)} />
      </Section>
    </>
  );
}

function Usage({ label, current, limit, unit }: { label: string; current: number | null; limit: number; unit: string }) {
  const ratio = current !== null && limit > 0 ? current / limit : null;
  return (
    <div className="grid gap-1.5">
      <div className="flex justify-between gap-2 text-sm">
        {label}<span className="tabular-nums">{ratio === null ? "—" : (ratio * 100).toFixed(1) + "%"} / {limit > 0 ? unit : "—"}</span>
      </div>
      {ratio !== null && <meter className="h-3 w-full" aria-label={label} min={0} max={1} value={Math.min(ratio, 1)} />}
    </div>
  );
}
