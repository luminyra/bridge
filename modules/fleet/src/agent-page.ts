import type { Agent } from "./api";

export const pageSize = 20;
export const agentStatuses = ["busy", "failed", "stopped", "running", "starting", "stopping"] as const;
export const isAgentStatus = (value: string): value is Agent["status"] => agentStatuses.some(status => status === value);

// Older Fleet versions return a sorted array even when pagination is requested.
// Look uses this same adapter for its in-memory catalog.
export function pageFromArray(agents: Agent[], q: string, offset: number, limit: number, status = "", assignedNode = "") {
  const query = q.trim().toLowerCase();
  const labels = { stopped: "已停止", starting: "启动中", running: "运行中", busy: "执行中", stopping: "停止中", failed: "异常" };
  const matches = agents.filter(a => (!assignedNode || a.assignedNode === assignedNode) && (!status || a.status === status) && (!query || [a.id, a.name, a.model, a.workspace, a.status, labels[a.status],
    !a.node || a.node === "local" ? "本机 local" : a.node === "auto" ? "自动调度 automatic" : a.node, a.assignedNode, a.template, a.sandboxId,
  ].some(v => v?.toLowerCase().includes(query))));
  const online = agents.filter(a => a.pid > 0);
  const now = Date.now();
  const fresh = (at: string, age: number) => Math.abs(now - Date.parse(at)) <= age;
  const samples = online.flatMap(a => a.samples?.slice(-1) ?? []).filter(s => fresh(s.at, 12000));
  const containers = online.filter(a => a.template);
  const readings = containers.flatMap(a => a.samples?.at(-1)?.container ?? []).filter(c => fresh(c.at, 15000));
  const failed = agents.filter(a => a.status === "failed");
  return {
    ...(status && { status }),
    ...(assignedNode && { assignedNode }),
    items: matches.slice(offset, offset + limit), total: matches.length,
    summary: {
      total: agents.length, online: online.length, busy: online.filter(a => a.status === "busy").length,
      failed: failed.length, failedNames: failed.slice(0, 3).map(a => a.name), processSamples: samples.length,
      processCpu: samples.reduce((n, s) => n + s.cpu, 0), processRss: samples.reduce((n, s) => n + s.rss, 0),
      containers: containers.length, containerSamples: readings.length, containerCpuPending: readings.some(s => s.cpu == null),
      containerCpu: readings.reduce((n, s) => n + (s.cpu ?? 0), 0), containerMemory: readings.reduce((n, s) => n + s.memory, 0),
    },
  };
}

export type AgentPage = ReturnType<typeof pageFromArray>;
