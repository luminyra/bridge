import { z } from "zod";

export const taskStates = ["running", "completed", "failed", "aborted", "interrupted"] as const;
export const auditActions = [
  "agent.create",
  "agent.update",
  "agent.delete",
  "agent.start",
  "agent.stop",
  "agent.restart",
  "agent.prompt",
  "agent.abort",
  "agent.import",
  "batch.start", "batch.stop", "batch.cancel", "batch.retry",
  "node.pause", "node.resume", "node.limit", "node.reset",
] as const;
export const outcomes = ["success", "failed"] as const;
const task = z.object({
  id: z.string().min(1),
  agentId: z.string().min(1),
  agentName: z.string(),
  model: z.string(),
  startedAt: z.iso.datetime({ offset: true }),
  status: z.enum(taskStates),
  finishedAt: z.iso.datetime({ offset: true }).optional(),
});
const audit = z.object({
  id: z.string().min(1),
  at: z.iso.datetime({ offset: true }),
  actorId: z.string(),
  actorKind: z.string(),
  agentId: z.string().optional(),
  nodeId: z.string().optional(),
  batchId: z.string().optional(),
  action: z.string().min(1),
  outcome: z.enum(outcomes),
});
const common = { nextCursor: z.string().optional(), storage: z.enum(["file", "postgres"]).optional() };
const taskPage = z.object({ items: z.array(task), ...common });
const auditPage = z.object({ items: z.array(audit), ...common });
export type TaskRecord = z.infer<typeof task>;
export type AuditRecord = z.infer<typeof audit>;
export type HistoryKind = "tasks" | "audit";
export const filterKeys = { tasks: ["agent", "status"], audit: ["agent", "actor", "action", "outcome"] } as const;
export type Filters = Partial<Record<(typeof filterKeys)[HistoryKind][number], string>>;
export function historyParams(kind: HistoryKind, filters: Filters) {
  const params = new URLSearchParams();
  for (const key of filterKeys[kind]) if (filters[key]?.trim()) params.set(key, filters[key]!.trim());
  return params;
}
export function parseHistory(kind: HistoryKind, data: unknown) {
  return kind === "tasks" ? taskPage.safeParse(data) : auditPage.safeParse(data);
}
