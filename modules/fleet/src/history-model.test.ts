import assert from "node:assert/strict";
import { test } from "node:test";
import { fleetHistory } from "../../../look/fleet-history.ts";
import { historyParams, parseHistory } from "./history-model.ts";

test("history queries send allowed filters and refuse malformed or unknown responses", () => {
  assert.equal(historyParams("tasks", { agent: " review ", actor: "operator", status: "interrupted" }).toString(), "agent=review&status=interrupted");
  assert.ok(!parseHistory("audit", {}).success);
  const row = { id: "t-1", startedAt: "2026-01-02T00:00:00.123456789Z", agentId: "a", agentName: "A", model: "m", status: "interrupted" };
  assert.ok(parseHistory("tasks", { items: [row] }).success);
  assert.ok(!parseHistory("tasks", { items: [{ ...row, startedAt: "yesterday" }] }).success);
  assert.ok(!parseHistory("audit", { items: [row] }).success);
});

test("Look keeps opaque history pages distinct and metadata survives agent removal", () => {
  const h = fleetHistory(true);
  const agent = { id: "a", name: "A", model: "m" };
  for (let i = 0; i < 3; i++) {
    h.submit(agent);
    h.finish(agent.id, "completed");
  }
  h.log("a", "delete");
  const read = (query: string) => {
    const res = h.read("tasks", new URLSearchParams(query));
    assert.equal(res.status, 200);
    const parsed = parseHistory("tasks", res.body);
    assert.ok(parsed.success);
    return parsed.data;
  };
  const first = read("agent=a&limit=2");
  assert.equal(first.items.length, 2);
  assert.ok(first.nextCursor);
  const second = read("agent=a&limit=2&cursor=" + first.nextCursor);
  assert.equal(second.items.length, 1);
  assert.equal(second.nextCursor, undefined);
  assert.equal(new Set([...first.items, ...second.items].map((r) => r.id)).size, 3);
  assert.equal(read("status=failed").items.length, 0);
  const audit = h.read("audit", new URLSearchParams("action=agent.delete&agent=a"));
  assert.ok(parseHistory("audit", audit.body).success);
});
