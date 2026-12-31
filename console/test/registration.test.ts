import assert from "node:assert/strict";
import { test } from "node:test";

import { closeRegistration, needsClosure } from "../src/lib/registration.ts";

test("an app of its own closes its policy, one that joins other users leaves theirs", () => {
  const open = { admission: "open", signUp: [] };
  assert.equal(needsClosure(open, false), true);
  assert.deepEqual(closeRegistration(open, false), { identifiers: [], admission: "closed" });
  assert.equal(needsClosure(open, true), false);
  assert.equal(needsClosure({ admission: "open", signUp: ["email"] }, true), true);
  assert.deepEqual(closeRegistration(open, true), { identifiers: [] });
  assert.equal(needsClosure({}, false), true);
  assert.equal(needsClosure({ signUp: [] }, false), false);
});
