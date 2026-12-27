import assert from "node:assert/strict";
import { test } from "node:test";

import { dependents, matching, snapshot } from "./model.ts";

const data = snapshot.parse({
  observedAt: "2026-12-27T14:57:57.982412Z",
  services: [
    { name: "bell", pid: 3151, address: "http://127.0.0.1:18081", after: ["ward"] },
    { name: "quay", pid: 0, after: ["ward"] },
    { name: "ward", pid: 3149 },
  ],
});

test("Tug uses process states and keeps all dependencies when filtering", () => {
  const [bell, quay, ward] = data.services;
  assert.deepEqual(matching(data, "running", "3151"), [bell]);
  assert.deepEqual(matching(data, "stopped", ""), [quay]);
  assert.deepEqual(matching(data, "all", "18081"), [bell]);
  assert.deepEqual(matching(data, "running", "WARD"), [ward]);
  assert.deepEqual(matching(data, "stopped", "WARD"), []);
  assert.deepEqual(dependents(data).get(ward.name), ["bell", "quay"]);
});

test("Tug rejects invalid observation times and private URL fields", () => {
  assert.equal(snapshot.safeParse({ ...data, observedAt: "" }).success, false);
  for (const address of ["https://user:secret@example.com", "https://example.com/a", "https://example.com?key=x", "file:///tmp"]) {
    assert.equal(snapshot.safeParse({ ...data, services: [{ name: "bell", pid: 0, address }] }).success, false);
  }
});
