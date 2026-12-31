import assert from "node:assert/strict";
import { test } from "node:test";

import { refusalOf } from "./refusal.ts";

test("the refusals that a form can run into are known by coffer's words", () => {
  assert.deepEqual(refusalOf("a credential with this name exists"), { key: "nameTaken", value: "" });
  assert.deepEqual(refusalOf("subject: must be an active machine, or a user with the agent role, in the same organization or owned by you"), { key: "subject", value: "" });
  assert.deepEqual(refusalOf('constraints: repository "shanyu/nothing" was not found with this credential: not found'), { key: "unknownValue", value: "shanyu/nothing" });
  assert.equal(refusalOf("provider: no such provider"), undefined);
  assert.equal(refusalOf(""), undefined);
});
