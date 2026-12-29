import assert from "node:assert/strict";
import { test } from "node:test";
import { changes, devicePath, validate } from "./control.ts";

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
test("Pier device query cannot smuggle other inputs through node names", () => {
  assert.equal(devicePath("edge+1&user=xyz", 100), "/v1/admin/devices?node=edge%2B1%26user%3Dxyz&offset=100");
});
