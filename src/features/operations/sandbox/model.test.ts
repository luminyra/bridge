import assert from "node:assert/strict";
import { test } from "node:test";

import { bytes, extension, leases, sample } from "./model.ts";

test("extend requests a lifetime from now and never offers an unchanged expiry", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  const lease = { expires_at: "2026-12-27T12:10:00Z", max_expires_at: "2026-12-27T12:30:00Z" };
  assert.deepEqual(extension(lease, now), { min: 601, max: 1800 });
  assert.deepEqual(extension(lease, now + 60_000), { min: 541, max: 1740 });
  const { min, max } = extension({ ...lease, expires_at: lease.max_expires_at }, now);
  assert.ok(min > max);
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
