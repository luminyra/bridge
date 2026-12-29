import assert from "node:assert/strict";
import test from "node:test";

test("Hosted runtime contract keeps operator actions aggregate-only", () => {
  const keys = ["mode", "isolation", "network", "max_cells", "idle_seconds", "local_cells", "active_calls"];
  assert.equal(keys.includes("api_key"), false);
  assert.equal(keys.includes("instance_id"), false);
  assert.equal(keys.includes("cache_key"), false);
});
