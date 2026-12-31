import { z } from "zod";

const count = z.int().nonnegative();
const name = z.string().min(1);
const token = /^[!-~]+$/;
const validToken = (value: string) => token.test(value) && !/[.*>]/.test(value);
const service = z.object({
  id: z.int().min(1).max(65535), name, subject: z.string(), timeout_ms: count,
});
const limits = z.object({ rate: z.number().nonnegative(), burst: count, max_sessions: z.int().positive() });
const release = z.object({ revision: count, at: z.string(), actor: z.string(), services: z.array(service), limits });
export const cluster = z.object({
  nodes: z.array(z.object({
    node: name.refine(validToken), version: z.string(), revision: count, online: z.boolean(), draining: z.boolean(),
    applied_drain: z.boolean(), ready: z.boolean(), connections: count, pending: count, requests: count,
    seen_at: z.string(), error: z.string().default(""),
  })),
  releases: z.array(release).min(1),
});
export type ClusterState = z.infer<typeof cluster>;
export type Release = z.infer<typeof release>;
export type Config = Pick<Release, "services" | "limits">;
export const devices = z.object({ total: count, devices: z.array(z.object({
  user: name, device: z.string(), connection: name, transport: z.string(), platform: z.string(),
})) });
export const audit = z.object({ events: z.array(z.object({
  at: z.string(), actor: z.string(), action: z.string(), node: z.string().optional(), user: z.string().optional(),
  device: z.string().optional(), revision: count.optional(), result: z.string(),
})), next: count.default(0) });

// auditPath is the page of the audit log before a record, or the newest.
export const auditPath = (before: number) => "/v1/admin/audit" + (before ? "?before=" + before : "");

// drainEffect says what draining a node does to the clients connected to it.
export function drainEffect(nodes: ClusterState["nodes"], node: string, zh: boolean) {
  const effect = zh ? "停止接入新连接，并分批要求现有客户端重新连接到其他节点。" : "Stop admitting new connections and ask existing clients, in batches, to reconnect to other nodes.";
  if (nodes.some(n => n.node !== node && n.online && !n.draining)) return effect;
  return effect + (zh ? "当前没有其他可接入的节点，所有客户端都会掉线，直到有节点恢复。" : " No other node takes connections now: every client goes offline until one does.");
}

export function devicePath(node: string, offset: number) {
  return "/v1/admin/devices?" + new URLSearchParams({ node, offset: String(offset) });
}

export function validate(config: Config, zh: boolean) {
  if (!limits.safeParse(config.limits).success) return zh ? "速率与突发量不能为负，限流桶容量必须为正整数。" : "Use non-negative rate and burst, and a positive bucket capacity.";
  const ids = new Set<number>(), names = new Set<string>();
  for (const s of config.services) {
    if (!service.safeParse(s).success || !s.name.trim() || !(s.subject || s.name).split(".").every(validToken))
      return zh ? "每条路由需要 1–65535 的标识、名称、有效的 NATS 主题和非负整数超时。" : "Each route needs an ID from 1–65535, a name, a valid NATS subject and a non-negative integer timeout.";
    if (ids.has(s.id)) return (zh ? "服务标识重复 " : "Duplicate service ID ") + s.id;
    if (names.has(s.name)) return (zh ? "服务名称重复 " : "Duplicate service name ") + s.name;
    names.add(s.name);
    ids.add(s.id);
  }
}

export function changes(before: Config, after: Config) {
  const labels = (v: Config) => new Map([
    ...Object.entries(v.limits).map(([key, value]) => [key, String(value)] as const),
    ...v.services.map(s => ["#" + s.id, s.name + " → " + (s.subject || "∅") + " · " + s.timeout_ms + " ms"] as const),
  ]);
  const a = labels(before), b = labels(after);
  return [...new Set([...a.keys(), ...b.keys()])].filter(key => a.get(key) !== b.get(key))
    .map(key => ({ key, before: a.get(key) ?? "—", after: b.get(key) ?? "—" }));
}
