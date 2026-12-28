import assert from "node:assert/strict";
import { test } from "node:test";
import { credentialOf } from "./credential.ts";

test("only settings of the requested app describe its credential", () => {
  for (const name of ["bell", "crate", "lark", "murmur"] as const) {
    assert.equal(credentialOf(name, "one", { app: { appId: "one" } }), "missing");
    assert.equal(credentialOf(name, "one", { app: { appId: "one" }, wardKeyHint: "masked" }), "ready");
    assert.equal(credentialOf(name, "one", { app: { appId: "one" }, wardKeyHint: "masked", wardKeyProblem: "unreadable" }), "invalid");
    assert.equal(credentialOf(name, "one", { app: { appId: "another" } }), undefined);
    assert.equal(credentialOf(name, "one", { app: { appId: "one" }, wardKeyHint: 2 }), undefined);
  }
  assert.equal(credentialOf("bell", "one", { app: { appId: "one", wardKeyRefused: true } }), "invalid");
  assert.equal(credentialOf("bell", "one", { app: { appId: "one", problem: "unreadable", stopped: true } }), "brokenSettings");
  assert.equal(credentialOf("mast", "one", { appId: "one", eventsOnly: true }), "unused");
  assert.equal(credentialOf("mast", "one", { appId: "one", wardKeyHint: "masked" }), "ready");
  assert.equal(credentialOf("mast", "one", { appId: "one" }), "missing");
  assert.equal(credentialOf("till", "one", { id: "one", ward_key_hint: "masked" }), "ready");
  assert.equal(credentialOf("till", "one", { id: "another", ward_key_hint: "" }), undefined);
  assert.equal(credentialOf("till", "one", { id: "one" }), undefined);
  assert.equal(credentialOf("till", "one", {}), undefined);
});
