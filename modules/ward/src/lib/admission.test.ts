import assert from "node:assert/strict";
import { test } from "node:test";
import { admission, signUpLabel, signUpRequest } from "./admission.ts";

test("Ward policies override identifier counts while legacy apps retain their existing meaning", () => {
  assert.equal(admission({ signUp: [] }), "closed");
  assert.equal(admission({ signUp: ["phone"] }), "open");
  assert.equal(admission({ signUp: [], admission: "open" }), "open");
  assert.equal(signUpLabel({ signUp: ["phone"], admission: "invite_only" }), "apps.signUpInvite");
  assert.equal(signUpLabel({ signUp: ["email"], admission: "closed" }), "apps.signUpClosed");
});

test("identifier edits never change admission implicitly or send new fields to legacy servers", () => {
  const identifiers = ["email"];
  assert.deepEqual(signUpRequest({}, identifiers, "open"), { identifiers });
  assert.deepEqual(signUpRequest({ admission: "invite_only" }, identifiers, "invite_only"), { identifiers });
  assert.deepEqual(signUpRequest({ admission: "closed" }, identifiers, "invite_only"), { identifiers, admission: "invite_only" });
});
