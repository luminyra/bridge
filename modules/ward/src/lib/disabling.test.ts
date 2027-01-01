import assert from "node:assert/strict";
import { test } from "node:test";

import { endAfter } from "./disabling.ts";

test("a term of days ends, and an open one does not", () => {
  const now = Date.UTC(2027, 0, 1, 8);
  assert.equal(endAfter("7", now), "2027-01-08T08:00:00.000Z");
  assert.equal(endAfter("open", now), undefined);
  assert.equal(endAfter("none", now), undefined);
});
