import assert from "node:assert/strict";
import { test } from "node:test";
import { beaconScope } from "./beacon-status.ts";

test("Beacon confirms only a scoped, authorized operator response and returns no other app data", async () => {
  assert.deepEqual(await beaconScope("shop", async (query) => {
    assert.deepEqual(query, { app_id: "shop" });
    return { env: "dev", apps: ["shop", "other"], destinations: ["https://example.org/"] };
  }), { env: "dev" });
  assert.equal(await beaconScope("other", async () => ({ env: "dev", apps: ["shop"] })), null);
  assert.equal(await beaconScope("shop", async () => ({ apps: ["shop"] })), null);
  assert.equal(await beaconScope("", async () => assert.fail("must never issue an unscoped probe")), null);
});

test("denial cannot distinguish access from configuration; a transport failure remains an error", async () => {
  assert.equal(await beaconScope("shop", async () => { throw Object.assign(new Error("Forbidden"), { status: 403 }); }), null);
  await assert.rejects(beaconScope("shop", async () => { throw new Error("Offline"); }), /Offline/);
});
