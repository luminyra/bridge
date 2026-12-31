import assert from "node:assert/strict";
import { test } from "node:test";

import type { Grant } from "./api.ts";
import { overlaps } from "./grants.ts";

const grant = (id: string, repositories: string[], more: Partial<Grant> = {}) => ({ id, subject: "m", action: "comment", live: true, constraints: { repository: repositories.map((value) => ({ value })) }, ...more }) as Grant;

test("a grant overlaps another that is in force, for the same machine and action, in one of its places", () => {
  const g = grant("1", ["1", "2"]);
  assert.equal(overlaps(g, grant("2", ["2", "3"], { credential_id: "other" })), true);
  assert.equal(overlaps(g, g), false);
  assert.equal(overlaps(g, grant("2", ["3"])), false);
  assert.equal(overlaps(g, grant("2", ["2"], { live: false })), false);
  assert.equal(overlaps(g, grant("2", ["2"], { action: "read" })), false);
  assert.equal(overlaps(g, grant("2", ["2"], { subject: "n" })), false);
});
