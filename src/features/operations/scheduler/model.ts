const states: Record<string, string> = {
  queued: "排队中", delivered: "待确认", running: "执行中", unknown: "结果未知",
  succeeded: "已成功", failed: "已失败", canceled: "已取消", expired: "已过期",
};
export const triggers: Record<string, string> = { signal: "信号", deadline: "截止时间", "lease-expiry": "租约过期" };
export const stateLabel = (value: string, zh: boolean) => zh ? states[value] ?? value : value;
export const triggerLabel = (value: string, zh: boolean) => zh ? triggers[value] ?? value : value;

export interface Crew {
  enabled: boolean;
  executors: { id: string; generation: number; online: boolean; draining: boolean; seen?: string }[];
  commands: { id: string; executor: string; state: string; delivery: number; attempts: number; updated: string }[];
  more: boolean;
}

export interface Tide {
  enabled: boolean;
  leaseSeconds: number;
  sweepSeconds: number;
  transitions: { id: string; kind: string; event: string; from: string; to: string; trigger: string; version: number; time: string }[];
}

const local = (zh: boolean) => [{ label: zh ? "调度模式" : "Scheduling", value: zh ? "仅本机" : "Local only" }];

export function crewFigures(data: Crew, zh: boolean) {
  if (!data.enabled) return local(zh);
  const online = data.executors.filter((e) => e.online).length;
  const draining = data.executors.filter((e) => e.online && e.draining).length;
  return [
    { label: zh ? "在线执行器" : "Online", value: `${online} / ${data.executors.length}`, tone: online < data.executors.length ? "warn" as const : undefined },
    { label: zh ? "排空中" : "Draining", value: draining },
    { label: zh ? "未完成命令" : "Outstanding", value: data.more ? `${data.commands.length}+` : data.commands.length },
  ];
}

export function tideFigures(data: Tide, zh: boolean) {
  if (!data.enabled) return local(zh);
  return [
    { label: zh ? "状态变更" : "Transitions", value: data.transitions.length },
    { label: zh ? "执行租期" : "Lease duration", value: `${data.leaseSeconds} s` },
    { label: zh ? "清扫间隔" : "Sweep interval", value: `${data.sweepSeconds} s` },
  ];
}
