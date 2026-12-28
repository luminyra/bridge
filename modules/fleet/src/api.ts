import type { Connection } from "@luminyra/console/embed";
import { keepPreviousData, QueryClient } from "@tanstack/react-query";
import { i18n } from "@/lib/text";
import { type AgentPage, pageFromArray, pageSize } from "./agent-page";
import { Berth } from "../../berth/src/api";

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
  };
export type WorkerNode = {
  id: string;
  online: boolean;
  active: number;
  capacity: number;
  models: string[] | null;
  templates: string[] | null;
  lastSeen: string;
};
export type Info = { storage?: "memory" | "postgres"; root: string; models: string[]; nodes?: WorkerNode[]; templates?: string[] };
export type Action = "start" | "stop" | "restart" | "abort" | "prompt" | "delete";
export const agentPath = (id: string) => "agents/" + encodeURIComponent(id);

const errors: Record<string, string> = {
  "invalid Berth machine ID": "请填写 machine_ 开头的 Ward 机器 ID（小写 UUID）。",
  "Berth machine already assigned": "这台机器已关联其他 Agent，请使用独立的 Ward 机器 ID。",
  "invalid name": "名称不能为空或超过 120 字节。",
  "no remote workers configured": "服务端尚未配置远程节点。",
  "unknown node": "未找到指定的执行节点。",
  "sandbox workspace must be /work": "沙箱工作目录必须是 /work。",
  "template not allowed": "本机未启用此沙箱模板。",
  "template not available on worker": "执行节点未提供此模板。",
  "invalid relative worker workspace": "请使用节点根目录下的相对路径，不要包含 .. 或多余的分隔符。",
  "no matching worker available": "没有符合模型、模板和容量要求的在线节点，请检查节点列表。",
  "invalid workspace": "工作目录必须存在，并且位于指定的根目录内。",
  "model not allowed": "模型不可用，请刷新模型列表。",
  "operation conflicts with current state": "Agent 状态已变更，请刷新后再试。",
  "agent not found": "未找到此 Agent，请刷新列表。",
  "agent operation failed": "操作失败，请检查事件记录和服务日志。",
  "invalid JSON or request too large": "请求格式有误，或内容超过 64 KiB。",
};

type FleetConnection = Pick<Connection, "server" | "bearer" | "expired"> & {
  berth?: Pick<Connection, "server" | "bearer" | "expired"> & { signedIn: () => boolean };
};

export class FleetError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export class Fleet {
  readonly client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 1000 } } });
  readonly berth?: Berth;
  constructor(private readonly connection: FleetConnection) {
    if (connection.berth) this.berth = new Berth(connection.berth);
  }

  berthSignedIn() {
    return this.connection.berth?.signedIn() ?? false;
  }

  async request<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
    const token = await this.connection.bearer();
    const response = await fetch(new URL("api/" + path, this.connection.server), {
      method,
      signal,
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      headers: { Authorization: "Bearer " + token, ...(data ? { "Content-Type": "application/json" } : {}) },
      body: JSON.stringify(data),
    });
    if (response.status === 401) this.connection.expired();
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      const zh = i18n.language.startsWith("zh");
      throw new FleetError(response.status, (zh && errors[error?.error]) || error?.error || (zh ? "请求失败" : "Request failed") + " (HTTP " + response.status + ")");
    }
    return response.status === 204 ? (undefined as T) : response.json();
  }

  agents(q = "", offset = 0, limit = pageSize, interval = 2500, status = "") {
    return {
      queryKey: ["agents", q, offset, limit, status],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        if (q) params.set("q", q);
        if (status) params.set("status", status);
        const data = await this.request<AgentPage | Agent[]>("agents?" + params, "GET", undefined, signal);
        if (Array.isArray(data)) return { ...pageFromArray(data, q, offset, limit, status), legacy: true };
        if (status && data.status !== status) throw new Error(i18n.language.startsWith("zh") ? "此 Fleet 版本不支持精确状态筛选。请清除状态筛选，或升级 Fleet。" : "This Fleet version does not support exact status filters. Clear the status filter or upgrade Fleet.");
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
