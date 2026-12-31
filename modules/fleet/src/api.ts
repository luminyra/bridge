import type { Connection } from "@luminyra/console/embed";
import { mutations } from "@luminyra/console/lib/cache";
import { keepPreviousData, QueryClient } from "@tanstack/react-query";
import { i18n } from "../../../src/lib/text.ts";
import { sdkFetch } from "../../../src/lib/sdk.ts";
import type { ControlPlane } from "./control-plane";
import { type AgentPage, pageFromArray, pageSize } from "./agent-page";
import { Berth } from "../../berth/src/api";

export { controlPlaneUnavailable, type ControlPlane } from "./control-plane";

export const machinePattern = "machine_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export type Config = { name: string; workspace: string; model: string; node?: string; template?: string; berthMachineId?: string };
export type ContainerSample = {
  at: string;
  cpu: number | null;
  memory: number;
  memoryLimit: number;
  cpuLimit: number;
  pids: number;
  readBytes: number;
  writeBytes: number;
};
export type Sample = { at: string; cpu: number; rss: number; processes: number; container?: ContainerSample };
type Placement = { assignedNode?: string; sandboxId?: string };
export type Entry = Placement & { at: string; type: string; text: string; input?: number; output?: number; session?: string };
export type Agent = Config &
  Placement & {
    id: string;
    status: "stopped" | "starting" | "running" | "busy" | "stopping" | "failed";
    pid: number;
    session: string;
    startedAt?: string;
    samples?: Sample[];
    events?: Entry[];
    // desired is what an operator last asked for. An agent that is down although
    // it should run is started again by Fleet; recovery says when.
    desired?: "running" | "stopped";
    recovery?: { state: "waiting" | "suspended"; reason: string; attempts: number; nextAt?: string };
  };
// stoppable also takes an agent that is down but would be started again.
export const stoppable = (a: Agent) => a.pid ? a.status === "running" || a.status === "busy" : a.desired === "running";
export type WorkerNode = {
  id: string;
  online: boolean;
  active: number;
  capacity: number;
  shared?: boolean;
  maxRuns?: number;
  admission?: { persistent?: boolean; paused: boolean; limit: number; starting: number; failures: number; timeouts: number };
  models: string[] | null;
  templates: string[] | null;
  lastSeen: string;
};
export function slots(n: WorkerNode) {
  if (!n.online || n.admission?.paused) return 0;
  return Math.max(0, Math.min(n.capacity, n.admission?.limit || n.capacity) - n.active);
}
export type Info = {
  batches?: boolean;
  storage?: "memory" | "postgres";
  root: string;
  models: string[];
  nodes?: WorkerNode[];
  templates?: string[];
  controlPlane?: ControlPlane;
};
export type Action = "start" | "stop" | "restart" | "abort" | "prompt" | "delete";
export const agentPath = (id: string) => "agents/" + encodeURIComponent(id);

const errors: Record<string, string> = {
  "invalid worker capacity limit": "请确认节点在线，且限额不超过节点容量",
  "worker control unavailable": "执行节点控制暂不可用",
  "invalid Berth machine ID": "请填写 machine_ 开头的身份服务机器标识（小写 UUID）。",
  "Berth machine already assigned": "这台机器已关联其他智能体，请使用独立的身份服务机器标识。",
  "invalid name": "名称不能为空或超过 120 字节。",
  "no remote workers configured": "服务端尚未配置远程节点。",
  "unknown node": "未找到指定的执行节点。",
  "sandbox workspace must be /work": "沙箱工作目录必须是 /work。",
  "template not allowed": "本机未启用此沙箱模板。",
  "template not available on worker": "执行节点未提供此模板。",
  "invalid relative worker workspace": "请使用节点根目录下的相对路径，不要包含 .. 或多余的分隔符。",
  "no matching worker available": "没有可分配的在线节点，请检查模型、模板、调度暂停状态和容量上限。",
  "invalid workspace": "工作目录必须存在，并且位于指定的根目录内。",
  "model not allowed": "模型不可用，请刷新模型列表。",
  "operation conflicts with current state": "智能体状态已变更，请刷新后再试。",
  "agent not found": "未找到此智能体，请刷新列表。",
  "agent operation failed": "操作失败，请检查事件记录和服务日志。",
  "batch changed, preview expired or queue full": "批次状态已变化、预览已过期或队列已满，请重新预览。",
  "batch exceeds 10000 agents; narrow the filter": "匹配超过 10,000 个智能体，请缩小筛选范围。",
  "batch storage unavailable": "批次存储暂时不可用，请刷新检查结果。",
  "batch not found": "此批次已不在最近记录中。",
  "invalid JSON or request too large": "请求格式有误，或内容超过 64 KiB。",
  "control plane unavailable": "智能体工作台控制面暂不可用，只能停止智能体和取消任务。",
};

type FleetConnection = Pick<Connection, "server" | "bearer" | "expired"> & {
  berth?: Pick<Connection, "server" | "bearer" | "expired"> & { signedIn: () => boolean };
};

export class FleetError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class Fleet {
  readonly client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 1000 }, mutations } });
  readonly berth?: Berth;
  private readonly connection: FleetConnection;

  constructor(connection: FleetConnection) {
    this.connection = connection;
    if (connection.berth) this.berth = new Berth(connection.berth);
  }

  berthSignedIn() {
    return this.connection.berth?.signedIn() ?? false;
  }

  async request<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
    const response = await sdkFetch(this.connection, new URL("api/" + path, this.connection.server), {
      method,
      signal,
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      headers: data ? { "Content-Type": "application/json" } : {},
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      const zh = i18n.language.startsWith("zh");
      throw new FleetError(response.status, (zh && errors[error?.error]) || error?.error || (zh ? "请求失败" : "Request failed") + " (HTTP " + response.status + ")");
    }
    return response.status === 204 ? (undefined as T) : response.json();
  }

  agents(q = "", offset = 0, limit = pageSize, interval = 2500, status = "", assignedNode = "") {
    return {
      queryKey: ["agents", q, offset, limit, status, assignedNode],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        if (assignedNode) params.set("assignedNode", assignedNode);
        if (q) params.set("q", q);
        if (status) params.set("status", status);
        const data = await this.request<AgentPage | Agent[]>("agents?" + params, "GET", undefined, signal);
        if (Array.isArray(data)) return { ...pageFromArray(data, q, offset, limit, status, assignedNode), legacy: true };
        if (assignedNode && data.assignedNode !== assignedNode) throw new Error(i18n.language.startsWith("zh") ? "无法确认节点分配，请刷新。" : "Could not verify worker assignments. Refresh and try again.");
        if (status && data.status !== status) throw new Error(i18n.language.startsWith("zh") ? "此智能体工作台版本不支持精确状态筛选。请清除状态筛选，或升级智能体工作台。" : "This Fleet version does not support exact status filters. Clear the status filter or upgrade Fleet.");
        return { ...data, legacy: false };
      },
      placeholderData: keepPreviousData,
      refetchInterval: interval,
    };
  }

  async refresh() {
    await Promise.all([this.client.invalidateQueries(), this.berth?.refresh()]);
  }
}
