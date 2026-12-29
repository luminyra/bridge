import { auditActions, outcomes, taskStates, type AuditRecord, type TaskRecord, type HistoryKind } from "../modules/fleet/src/history-model.ts";

type Agent = { id: string; name: string; model: string };
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

// Local-only examples. Submitted text, event payloads and plugin data never enter these lists.
export function fleetHistory(empty = false) {
  let serial = 0;
  const tasks: TaskRecord[] = [],
    audit: AuditRecord[] = [];
  const started = (agent: Agent, at: string): TaskRecord => ({
    id: "task-look-" + ++serial,
    agentId: agent.id,
    agentName: agent.name,
    model: agent.model,
    startedAt: at,
    status: "running",
  });
  const entry = (agentId: string, action: string, at: string, outcome: AuditRecord["outcome"] = "success"): AuditRecord => ({
    id: "audit-look-" + ++serial,
    agentId,
    action,
    at,
    outcome,
    actorKind: "user",
    actorId: "look-operator",
  });
  for (let i = 0; i < 26; i++) {
    const agent = i % 3 === 0 ? { id: "docs", name: "文档整理", model: "weir/assistant" } : { id: "review", name: "代码审阅", model: "weir/review" };
    const at = ago(300 + i * 1800);
    const task = started(agent, at);
    task.status = i % 9 === 0 ? "interrupted" : i % 8 === 0 ? "failed" : i % 6 === 0 ? "aborted" : "completed";
    if (task.status !== "interrupted") task.finishedAt = ago(270 + i * 1800);
    tasks.push(task);
    audit.push(entry(agent.id, "agent.prompt", at));
  }
  const docs = started({ id: "docs", name: "文档整理", model: "weir/assistant" }, ago(15));
  tasks.unshift(docs);
  audit.unshift(entry("docs", "agent.prompt", docs.startedAt));
  audit.push(entry("checks", "agent.start", ago(86500), "failed"));
  if (empty) {
    tasks.length = 0;
    audit.length = 0;
  }
  function finish(id: string, status: TaskRecord["status"]) {
    const row = tasks.find((r) => r.agentId === id && r.status === "running");
    if (row) {
      row.status = status;
      row.finishedAt = ago(0);
    }
  }
  function read(kind: HistoryKind, q: URLSearchParams) {
    const rows = kind === "tasks" ? tasks : audit;
    if (kind === "tasks" && q.get("status") && !taskStates.some((v) => v === q.get("status"))) return { status: 400, body: { error: "Invalid task status" } };
    if (
      kind === "audit" &&
      ((q.get("outcome") && !outcomes.some((v) => v === q.get("outcome"))) || (q.get("action") && !auditActions.some((v) => v === q.get("action"))))
    )
      return { status: 400, body: { error: "Invalid audit filter" } };
    const filtered = rows.filter(
      (row) =>
        (!q.get("agent") || q.get("agent") === row.agentId) &&
        ("startedAt" in row
          ? !q.get("status") || q.get("status") === row.status
          : (!q.get("actor") || q.get("actor") === row.actorId) &&
            (!q.get("action") || q.get("action") === row.action) &&
            (!q.get("outcome") || q.get("outcome") === row.outcome)),
    );
    const cursor = q.get("cursor"),
      start = cursor ? filtered.findIndex((r) => r.id === cursor) + 1 : 0,
      limit = Number(q.get("limit") || 20);
    if ((cursor && !start) || !Number.isInteger(limit) || limit < 1 || limit > 100) return { status: 400, body: { error: "Invalid page" } };
    const items = filtered.slice(start, start + limit);
    return {
      status: 200,
      body: { items, ...(kind === "audit" && { storage: "postgres" }), ...(start + items.length < filtered.length && { nextCursor: items.at(-1)!.id }) },
    };
  }
  return {
    read,
    finish,
    submit: (a: Agent) => tasks.unshift(started(a, ago(0))),
    node: (nodeId: string, action: string) => audit.unshift({ ...entry("", "node." + action, ago(0)), nodeId }),
    log: (id: string, action: string) => audit.unshift(entry(id, "agent." + action, ago(0))),
  };
}
