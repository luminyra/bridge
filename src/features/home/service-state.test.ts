import assert from "node:assert/strict";
import test from "node:test";
import { serviceState } from "./service-state.ts";

test("a service has exactly one chart state, including unread and signed-out summaries", () => {
  const results = [undefined, "loading", "waiting", "alert", "both", "clear"] as const;
  for (const result of results) {
    assert.equal(serviceState("asking", result), "reading");
    assert.equal(serviceState("apart", result), "apart");
    assert.equal(serviceState("failed", result), "alert");
  }
  assert.deepEqual(results.map(result => serviceState("open", result)),
    ["reading", "reading", "waiting", "alert", "alert", "clear"]);
});
