import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { chosen, eventTypes, picked } from "./webhook.ts";

test("the console knows every type that mast sends", () => {
  const source = new URL("../../../../../mast/event/event.go", import.meta.url);
  if (!existsSync(source)) {
    assert.deepEqual([...eventTypes].sort(), ["event.ingested", "experiment.concluded", "flag.killed", "flag.release.published"]);
    return;
  }
  const go = readFileSync(source, "utf8");
  assert.deepEqual([...go.matchAll(/\sType = "([a-z.]+)"/g)].map((m) => m[1]).sort(), [...eventTypes].sort());
});

test("patterns become types to pick, and all of them none", () => {
  assert.deepEqual(picked([]), eventTypes);
  assert.deepEqual(picked(["*"]), eventTypes);
  assert.deepEqual(picked(["flag.*"]), ["flag.release.published", "flag.killed"]);
  assert.deepEqual(picked(["flag.killed", "event.ingested"]), ["flag.killed", "event.ingested"]);
  assert.deepEqual(chosen(eventTypes), []);
  assert.deepEqual(chosen(["flag.killed"]), ["flag.killed"]);
});
