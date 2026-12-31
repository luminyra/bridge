import assert from "node:assert/strict";
import { test } from "node:test";

import { expiryDay, expiryPatch } from "./expiry.ts";

test("a key keeps the time it expires at until another day is picked", () => {
  const before = new Date(2027, 4, 6, 10, 0).toISOString();
  assert.equal(expiryDay(before), "2027-05-06");
  assert.deepEqual(expiryPatch("2027-05-06", before), {});
  assert.deepEqual(expiryPatch("", undefined), {});
  assert.deepEqual(expiryPatch("2027-05-07", before), { expires_at: new Date(2027, 4, 7, 23, 59, 59).toISOString() });
  assert.deepEqual(expiryPatch("2027-05-06", undefined), { expires_at: new Date(2027, 4, 6, 23, 59, 59).toISOString() });
  assert.deepEqual(expiryPatch("", before), { expires_at: "" });
});
