import assert from "node:assert/strict";
import { test } from "node:test";

import { names } from "../places.ts";
import { serviceGroups } from "./navigation.ts";

test("the rail and command menu list every service once, grouped by purpose", () => {
  const groups = serviceGroups(names.map((name) => ({ name })));
  assert.deepEqual(groups.map(({ group, services }) => [group, services.map((s) => s.name)]), [
    ["security", ["ward", "coffer"]],
    ["apps", ["bell", "till", "mast", "crate", "murmur", "lark"]],
    ["traffic", ["quay"]],
    ["ai", ["weir", "fleet", "berth"]],
    ["operations", ["atoll", "isle", "crew", "tide", "tug"]],
  ]);
});

test("groups without visible services disappear and a failed service keeps its place", () => {
  const failed = { name: "coffer", standing: "failed" } as const;
  const open = { name: "fleet", standing: "open" } as const;
  assert.deepEqual(serviceGroups([open, failed]), [
    { group: "security", services: [failed] },
    { group: "ai", services: [open] },
  ]);
  assert.deepEqual(serviceGroups([]), []);
});
