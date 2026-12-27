import assert from "node:assert/strict";
import { test } from "node:test";

import { bytes, extended, extension, inventory, leases, sample } from "./model.ts";

test("extend requests a lifetime from now and never offers an unchanged expiry", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  const lease = { expires_at: "2026-12-27T12:10:00Z", max_expires_at: "2026-12-27T12:30:00Z" };
  assert.deepEqual(extension(lease, now), { min: 601, max: 1800 });
  assert.deepEqual(extension(lease, now + 200), { min: 601, max: 1800 });
  assert.deepEqual(extension(lease, now + 60_000), { min: 541, max: 1740 });
  const { min, max } = extension({ ...lease, expires_at: lease.max_expires_at }, now);
  assert.ok(min > max);
});

test("only a later expiry for the same sandbox confirms an extension", () => {
  const row = { id: "01a2a202-8d43-7a49-bd6d-8588e016ad4d", expires_at: "2026-12-27T12:10:00Z" };
  const later = { ...row, expires_at: "2026-12-27T12:11:00Z" };
  assert.ok(extended(row, later));
  assert.ok(!extended(row, row));
  assert.ok(!extended(row, { ...later, id: "01a2a202-8d43-7a49-bd6d-8588e016ad4e" }));
  assert.ok(!extended(row, undefined));
});

test("an active lease outside the history window remains visible, with a bounded fallback for older servers", async () => {
  const row = {
    id: "01a2a202-8d43-7a49-bd6d-8588e016ad4d", template: "python", version: 7, state: "running", cpu: 1, memory_mib: 512,
    created_at: "2026-12-27T12:00:00Z", expires_at: "2026-12-27T12:10:00Z", max_expires_at: "2026-12-27T12:30:00Z",
  };
  const recent = Array.from({ length: 100 }, () => ({ ...row, id: crypto.randomUUID(), state: "ended" }));
  const paths: string[] = [];
  const result = await inventory(async (path) => {
    paths.push(path);
    return path.endsWith("?active=true") ? { active_only: true, leases: [row] } : { leases: recent };
  });
  assert.deepEqual(paths, ["/v1/leases", "/v1/leases?active=true"]);
  assert.deepEqual(result, { boxes: [row, ...recent], limited: false });
  assert.deepEqual(await inventory(async () => ({ leases: recent })), { boxes: recent, limited: true });
  const short = await inventory(async (path) => {
    assert.equal(path, "/v1/leases");
    return { leases: [row] };
  });
  assert.deepEqual(short, { boxes: [row], limited: false });
});

test("the tenant response supports UUIDv7 and leaves out provider-only fields", () => {
  const row = {
    id: "01a2a202-8d43-7a49-bd6d-8588e016ad4d", template: "python", version: 7, state: "running", cpu: 1, memory_mib: 512,
    created_at: "2026-12-27T12:00:00Z", expires_at: "2026-12-27T12:10:00Z", max_expires_at: "2026-12-27T12:30:00Z",
  };
  assert.deepEqual(leases.parse({ leases: [{ ...row, provider: "internal" }] }).leases, [row]);
  assert.equal(leases.safeParse({ leases: [{ ...row, id: "../bad" }] }).success, false);
});

test("CPU warming up is distinct from idle and working-set readings are bytes", () => {
  const stats = { at: "2026-12-27T12:00:00Z", cpu: null, cpuLimit: 2, memory: 536870912, memoryLimit: 1073741824, pids: 17, readBytes: 8192, writeBytes: 0 };
  assert.equal(sample.parse(stats).cpu, null);
  assert.equal(sample.parse({ ...stats, cpu: 0 }).cpu, 0);
  assert.equal(bytes(stats.memory), "512.0 MiB");
  assert.equal(bytes(stats.memoryLimit), "1.00 GiB");
});
