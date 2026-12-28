import assert from "node:assert/strict";
import { test } from "node:test";

import { names } from "../places.ts";
import { serviceGroups, serviceKeywords } from "./navigation.ts";

test("service search always includes both catalogs, code names and aliases", () => {
  for (const name of names) {
    const words = serviceKeywords(name);
    assert.ok(words.includes(name));
    assert.ok(words.every((w) => w.length > 0));
  }
  for (const word of ["IAM", "Identity", "身份"]) assert.ok(serviceKeywords("ward").includes(word));
  for (const word of ["Payments", "支付"]) assert.ok(serviceKeywords("till").includes(word));
});

test("the rail and command menu list every service once, grouped by purpose", () => {
  const groups = serviceGroups(names.map((name) => ({ name })));
  assert.deepEqual(groups.map(({ group, services }) => [group, services.map((s) => s.name)]), [
    ["security", ["ward", "coffer"]],
    ["apps", ["bell", "till", "mast", "crate", "murmur", "lark", "parley"]],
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
