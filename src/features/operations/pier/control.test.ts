import assert from "node:assert/strict";
import { test } from "node:test";
import { auditPath, changes, devicePath, drainEffect, validate } from "./control.ts";

const route = { id: 1, name: "chat", subject: "chat.events", timeout_ms: 0 };
const base = { services: [route], limits: { rate: 0.5, burst: 0, max_sessions: 10 } };
test("Pier route validation follows command IDs, literal NATS subjects and rate limits", () => {
  assert.equal(validate(base, false), undefined);
  for (const invalid of [{ id: 65536 }, { id: 0 }, { timeout_ms: 0.1 }, { subject: "a..b" }, { subject: "a.*" }, { subject: ">" }])
    assert.ok(validate({ ...base, services: [{ ...route, ...invalid }] }, false));
  assert.ok(validate({ ...base, services: [route, { ...route, id: 2 }] }, false));
  assert.ok(validate({ ...base, services: [route, route] }, false));
  assert.ok(validate({ ...base, limits: { ...base.limits, max_sessions: 0 } }, false));
});
test("Pier config review shows removals and limit changes, ignoring service order", () => {
  const next = { ...base, services: [route, { ...route, id: 2, name: "other" }] };
  assert.deepEqual(changes(next, { ...next, services: [...next.services].reverse() }), []);
  assert.deepEqual(changes(next, { ...base, limits: { ...base.limits, burst: 1 } }).map(c => c.key), ["burst", "#2"]);
});
test("draining says that clients reconnect, and warns when no other node takes them", () => {
  const node = (name: string, more = {}) => ({ node: name, version: "1", revision: 1, online: true, draining: false, applied_drain: false, ready: true, connections: 0, pending: 0, requests: 0, seen_at: "", error: "", ...more });
  assert.doesNotMatch(drainEffect([node("a"), node("b")], "a", false), /offline/);
  assert.match(drainEffect([node("a")], "a", false), /every client goes offline/);
  assert.match(drainEffect([node("a"), node("b", { draining: true }), node("c", { online: false })], "a", false), /every client goes offline/);
  assert.match(drainEffect([node("a")], "a", true), /所有客户端都会掉线/);
});

test("older audit pages are asked for by the record they end at", () => {
  assert.equal(auditPath(0), "/v1/admin/audit");
  assert.equal(auditPath(120), "/v1/admin/audit?before=120");
});

test("Pier device query cannot smuggle other inputs through node names", () => {
  assert.equal(devicePath("edge+1&user=xyz", 100), "/v1/admin/devices?node=edge%2B1%26user%3Dxyz&offset=100");
});
