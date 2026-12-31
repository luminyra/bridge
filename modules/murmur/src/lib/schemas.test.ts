import assert from "node:assert/strict";
import { test } from "node:test";

import { note, reason } from "./schemas.ts";

test("taking down needs a reason, and dismissing may do without", () => {
  assert.equal(reason.safeParse("  ").success, false);
  assert.equal(reason.parse(" rule 3 "), "rule 3");
  assert.equal(note.parse("  "), "");
  assert.equal(reason.parse("rule 3:\r\nadvertising\tagain\n"), "rule 3: advertising again");
  assert.equal(reason.safeParse("\n").success, false);
  for (const s of [reason, note]) assert.equal(s.safeParse("x".repeat(501)).success, false);
});
