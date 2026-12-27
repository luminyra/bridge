import { StatusPill, type Tone } from "@luminyra/console/cells";
import { CopyButton } from "@luminyra/console/copy-button";
import { EmptyState } from "@luminyra/console/empty-state";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Figure, Figures, List, ListItem, Section } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Input } from "@luminyra/console/ui/input";
import { When } from "@luminyra/console/when";
import { useQuery } from "@tanstack/react-query";
import { Box, Cpu, HardDrive, MemoryStick, Network } from "lucide-react";
import { useState } from "react";

import { type Api, operation } from "../operation";
import { Lifetime, Stop } from "./actions";
import { bytes, type Lease, leases, sample, templates } from "./model";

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

const list = async (api: Api) => leases.parse(await api("/v1/leases")).leases;
const running = (l: Lease) => l.state === "running";
const resources = (l: Pick<Lease, "cpu" | "memory_mib" | "disk_mib">, zh: boolean) =>
  `${l.cpu} CPU · ${bytes(l.memory_mib * 1024 ** 2)} ${zh ? "内存" : "RAM"}${l.disk_mib ? " · " + bytes(l.disk_mib * 1024 ** 2) + (zh ? " 磁盘" : " disk") : ""}`;

export const atoll = operation("atoll", {
  async load(api) {
    const [boxes, offers] = await Promise.all([list(api), api("/v1/templates")]);
    return { boxes, offers: templates.parse(offers).templates };
  },
  figures: ({ boxes, offers }, zh) => [
    { label: zh ? "运行中" : "Running", value: boxes.filter(running).length },
    { label: zh ? "等待启动" : "Pending", value: boxes.filter((l) => l.state === "starting" || l.state === "queued").length },
    { label: zh ? "可用模板" : "Templates", value: offers.length },
  ],
  View({ data: { boxes, offers }, zh, api, refresh }) {
    const [search, setSearch] = useState("");
    const filtered = boxes.filter((l) => `${l.template} ${l.id}`.toLowerCase().includes(search.trim().toLowerCase()));
    const hint = zh ? "按模板或租约 ID 搜索" : "Find a template or lease ID";
    const actions = { api, refresh, zh };
    return (
      <div className="grid min-w-0 gap-5">
        <Section title={zh ? "可用模板" : "Available templates"} flush>
          <List empty={!offers.length && (zh ? "当前身份没有可用模板。" : "No templates available to your account.")}>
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
                <Lifetime source={o} {...actions} />
              </ListItem>
            ))}
          </List>
        </Section>
        <Section
          title={zh ? "我的租约" : "My leases"}
          description={zh ? "显示当前身份最近的 100 条租约，包含已结束的沙箱。" : "Up to 100 recent leases of this account, including ended sandboxes."}
          action={<Input type="search" aria-label={hint} placeholder={hint} value={search} onChange={(e) => setSearch(e.target.value)} className="sm:w-56" />}
          flush
        >
          <List empty={!filtered.length && (zh ? "没有匹配的租约。" : "No matching leases.")}>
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
                      {running(l) && <Lifetime source={l} {...actions} />}
                      <Stop lease={l} {...actions} />
                    </div>
                  )}
                </ListItem>
              );
            })}
          </List>
        </Section>
      </div>
    );
  },
});

export const isle = operation("isle", {
  // Sampling every sandbox would make Docker do two reads per container on
  // every visit to the home page. Only sample the selected running lease.
  load: async (api) => (await list(api)).filter(running),
  figures: (boxes, zh) => [
    { label: zh ? "运行中" : "Running", value: boxes.length },
    { label: zh ? "分配核数" : "CPU allocated", value: boxes.reduce((n, l) => n + l.cpu, 0) },
    { label: zh ? "分配内存" : "RAM allocated", value: bytes(boxes.reduce((n, l) => n + l.memory_mib, 0) * 1024 ** 2) },
  ],
  View({ data: boxes, api, zh }) {
    const [id, setID] = useState("");
    const selected = boxes.find((l) => l.id === id) ?? boxes[0];
    if (!selected) return <EmptyState icon={Box}>{zh ? "当前身份没有运行中的沙箱。" : "Your account has no running sandboxes."}</EmptyState>;
    return (
      <div className="grid min-w-0 gap-5">
        <Section title={zh ? "工作容器" : "Work container"} description={zh ? "仅显示最近 100 条租约中运行的沙箱。每 10 秒采样一次。" : "Running sandboxes in your last 100 leases. Sampled every 10 seconds."}>
          <div className="flex min-w-0 items-center gap-2">
            <SelectDropdown aria-label={zh ? "选择租约" : "Select lease"} className="min-w-0" value={selected.id} onChange={setID}
              items={boxes.map((l) => ({ value: l.id, label: `${l.template} · v${l.version} · ${l.id}` }))} />
            <CopyButton compact value={selected.id} />
          </div>
        </Section>
        <Reading id={selected.id} api={api} zh={zh} />
      </div>
    );
  },
});

function Reading({ id, api, zh }: { id: string; api: Api; zh: boolean }) {
  const { data, error } = useQuery({
    queryKey: ["operations", "isle", "stats", id],
    queryFn: async () => sample.parse(await api(`/v1/leases/${id}/stats`)),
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
        <Figure icon={MemoryStick} label={zh ? "内存工作集" : "Working set"} value={bytes(data.memory)} sub={data.pids + (zh ? " 个 PID" : " PIDs")} />
        <Figure icon={HardDrive} label={zh ? "累计读取" : "Bytes read"} value={bytes(data.readBytes)} sub={zh ? "自容器启动" : "Since startup"} />
        <Figure icon={HardDrive} label={zh ? "累计写入" : "Bytes written"} value={bytes(data.writeBytes)} sub={zh ? "自容器启动" : "Since startup"} />
      </Figures>
      <Section title={zh ? "资源使用率" : "Resource usage"} action={<When value={data.at} />}>
        <Usage label="CPU" current={data.cpu} limit={data.cpuLimit * 100} unit={data.cpuLimit + (zh ? " 核" : " cores")} />
        <Usage label={zh ? "内存" : "Memory"} current={data.memory} limit={data.memoryLimit} unit={bytes(data.memoryLimit)} />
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
