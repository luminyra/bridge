import assert from "node:assert/strict";
import test from "node:test";
import { BeaconClient } from "@luminyra/beacon";
import { BellClient } from "@luminyra/bell";
import { BerthClient } from "@luminyra/berth";
import { CofferClient } from "@luminyra/coffer";
import { CrateClient } from "@luminyra/crate";
import { LarkClient } from "@luminyra/lark";
import { MastClient } from "@luminyra/mast";
import { MurmurClient } from "@luminyra/murmur";
import { TillClient } from "@luminyra/till";
import { WardClient } from "@luminyra/ward";
import { WeirClient } from "@luminyra/weir";
import { createWardClient } from "./platform-clients.ts";
import { sdkClient, sdkHttpOptions } from "./sdk.ts";

const connection = {
  server: "https://service.invalid/",
  bearer: async () => "user-token",
  expired: () => {},
};

test("platform factories use the installed HTTP SDK exports", () => {
  assert.ok(sdkClient(BeaconClient, connection) instanceof BeaconClient);
  assert.ok(sdkClient(BellClient, connection) instanceof BellClient);
  assert.ok(sdkClient(BerthClient, connection) instanceof BerthClient);
  assert.ok(sdkClient(CofferClient, connection) instanceof CofferClient);
  assert.ok(sdkClient(CrateClient, connection) instanceof CrateClient);
  assert.ok(sdkClient(LarkClient, connection) instanceof LarkClient);
  assert.ok(new MastClient({ ...sdkHttpOptions(connection), appId: "mast-app" }) instanceof MastClient);
  assert.ok(sdkClient(MurmurClient, connection) instanceof MurmurClient);
  assert.ok(sdkClient(TillClient, connection) instanceof TillClient);
  assert.ok(sdkClient(WeirClient, connection) instanceof WeirClient);
  assert.ok(createWardClient(connection, "ward-app") instanceof WardClient);
});

test("each service uses its own URL, current token and expiration callback", async (t) => {
  const calls: string[][] = [];
  t.mock.method(globalThis, "fetch", async (target: URL, init: RequestInit) => {
    calls.push([target.href, new Headers(init.headers).get("authorization") ?? ""]);
    return Response.json({}, { status: target.pathname.endsWith("/plugins") ? 401 : 200 });
  });

  let token = "first";
  const expired: string[] = [];
  const bell = sdkClient(BellClient, { server: "https://host.invalid/bell/", bearer: async () => token, expired: () => expired.push("bell") });
  const berth = sdkClient(BerthClient, { server: "https://host.invalid/berth/", bearer: async () => "operator", expired: () => expired.push("berth") });
  await bell.listInbox();
  await assert.rejects(berth.listPlugins(), { status: 401 });
  token = "renewed";
  await bell.listInbox();
  assert.deepEqual(expired, ["berth"]);
  assert.deepEqual(calls, [
    ["https://host.invalid/bell/v1/inbox", "Bearer first"],
    ["https://host.invalid/berth/v1/plugins", "Bearer operator"],
    ["https://host.invalid/bell/v1/inbox", "Bearer renewed"],
  ]);
});

test("Ward sends cookies only for public session calls", async (t) => {
  const client = createWardClient(connection, "ward-app");
  t.mock.method(globalThis, "fetch", async (target: URL, init: RequestInit) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.get("X-Ward-App"), "ward-app");
    const refresh = target.pathname === "/v1/sessions:refresh";
    assert.equal(init.credentials, refresh ? "include" : "omit");
    assert.equal(headers.get("Authorization"), refresh ? null : "Bearer user-token");
    return Response.json({});
  });
  await client.refresh();
  await client.getProfile();
});

test("Ward requires an application scope, and all services require secure addresses", () => {
  assert.throws(() => createWardClient(connection, ""), /Ward app ID required/);
  assert.throws(() => sdkClient(BellClient, { ...connection, server: "http://service.invalid/" }), /Invalid service URL/);
});
