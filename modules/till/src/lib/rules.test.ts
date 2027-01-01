import assert from "node:assert/strict";
import { test } from "node:test";

import { dropped, early } from "./rules.ts";

const uses = [
  { currency: "USD", kind: "plan", app: "shop", id: "pro" },
  { currency: "USD", kind: "pack", app: "shop", id: "pts" },
  { currency: "CNY", kind: "provider", id: "alipay" },
] as const;

test("a currency in use that is left out is named once", () => {
  assert.deepEqual(dropped([...uses], ["CNY", "USD"], ["EUR"]), ["CNY", "USD"]);
  assert.deepEqual(dropped([...uses], [], ["CNY", "EUR"]), ["USD"]);
});

test("any currency leaves none out, and one not taken before is no matter of the change", () => {
  assert.deepEqual(dropped([...uses], ["USD"], []), []);
  assert.deepEqual(dropped([...uses], ["USD"], ["USD", "EUR"]), []);
});

test("bills are ready from 02:00 UTC", () => {
  assert.ok(early("00:00") && early("01:59"));
  assert.ok(!early("02:00") && !early("23:59") && !early(""));
});
