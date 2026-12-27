import assert from "node:assert/strict";
import { test } from "node:test";

import { crewFigures, tideFigures } from "./model.ts";

test("Crew counts live sessions and reports a partial command list", () => {
  const figures = crewFigures({
    enabled: true,
    executors: [
      { id: "online", generation: 1, online: true, draining: true },
      { id: "lost", generation: 2, online: false, draining: true },
    ],
    commands: [{ id: "cmd", state: "running", executor: "online", delivery: 1, attempts: 1, updated: "2026-12-27T01:02:03Z" }],
    more: true,
  }, false);
  assert.deepEqual(figures.map((f) => f.value), ["1 / 2", 1, "1+"]);
});

test("Tide distinguishes disabled scheduling from an empty transition history", () => {
  const data = { enabled: true, leaseSeconds: 15, sweepSeconds: 2, transitions: [] };
  assert.deepEqual(tideFigures(data, true).map((f) => f.value), [0, "15 s", "2 s"]);
  assert.deepEqual(tideFigures({ ...data, enabled: false }, false), [{ label: "Scheduling", value: "Local only" }]);
});
