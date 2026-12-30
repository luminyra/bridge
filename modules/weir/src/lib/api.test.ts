import assert from "node:assert/strict";
import test from "node:test";
import { WeirClient } from "@luminyra/weir";

import { api, ApiError, connect, me, whoami } from "./api.ts";
import { SessionOver } from "./ward.ts";

const connection = {
  server: "https://deck.invalid/api/weir/",
  ward: { issuer: "https://issuer.invalid", client_id: "console" },
  bearer: async () => "operator",
  expired: () => assert.fail("unexpected 401"),
};

test("Weir Ward self-service uses the SDK with the current identity, encoded IDs and scoped paths", async (t) => {
  let token = "operator";
  connect({ ...connection, bearer: async () => token });
  const requests: [string, string, unknown][] = [];
  const methods = (["me", "updateMe", "keys", "keyOptions", "createKey", "revokeKey", "usage", "budgets"] as const)
    .map((name) => t.mock.method(WeirClient.prototype, name));
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer " + token);
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(url.href.startsWith(connection.server + "weir/v1/me"));
    requests.push([init.method!, url.href.slice(connection.server.length), init.body && JSON.parse(String(init.body))]);
    return init.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({});
  });
  await whoami();
  token = "new-organization";
  await api.patch("/weir/v1/me", { avatar: "sample" });
  await api.get("/weir/v1/me/keys", { after: "a/b", limit: 30 });
  await api.get("/weir/v1/me/key-options");
  await api.post("/weir/v1/me/keys", { name: "sample", rpm: 1 });
  await api.del("/weir/v1/me/keys/a%2Fb%3F");
  await api.get("/weir/v1/me/usage", { by: "day", split: "", project: undefined });
  await api.get("/weir/v1/me/budgets");
  for (const method of methods) assert.equal(method.mock.callCount(), 1);
  assert.deepEqual(requests, [
    ["GET", "weir/v1/me", undefined],
    ["PATCH", "weir/v1/me", { avatar: "sample" }],
    ["GET", "weir/v1/me/keys?after=a%2Fb&limit=30", undefined],
    ["GET", "weir/v1/me/key-options", undefined],
    ["POST", "weir/v1/me/keys", { name: "sample", rpm: 1 }],
    ["DELETE", "weir/v1/me/keys/a%2Fb%3F", undefined],
    ["GET", "weir/v1/me/usage?by=day", undefined],
    ["GET", "weir/v1/me/budgets", undefined],
  ]);
});

test("Weir keeps standalone keys and admin endpoints outside the personal SDK", async (t) => {
  connect(connection);
  const personal = t.mock.method(WeirClient.prototype, "me");
  const usage = t.mock.method(WeirClient.prototype, "usage");
  const requests: [string, string | null][] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    requests.push([url.pathname, new Headers(init.headers).get("Authorization")]);
    return Response.json({});
  });
  await api.get("/weir/v1/admin/usage");
  await me("sk_example");
  await api.get("/weir/v1/me/usage");
  assert.equal(personal.mock.callCount(), 0);
  assert.equal(usage.mock.callCount(), 0);
  assert.deepEqual(requests, [
    ["/api/weir/weir/v1/admin/usage", "Bearer operator"],
    ["/api/weir/weir/v1/me", "Bearer sk_example"],
    ["/api/weir/weir/v1/me/usage", "Bearer sk_example"],
  ]);
});

test("Weir preserves API errors and session expiration without HTTP retries", async (t) => {
  let expired = 0;
  connect({ ...connection, expired: () => expired++ });
  let status = 403;
  const send = t.mock.method(globalThis, "fetch", async () => Response.json({ title: "无访问权限" }, { status }));
  await assert.rejects(whoami(), (error) => error instanceof ApiError && error.status === 403 && error.message === "无访问权限");
  assert.equal(expired, 0);
  status = 401;
  await assert.rejects(whoami(), { status: 401 });
  assert.equal(expired, 1);
  connect({ ...connection, bearer: async () => { throw new SessionOver("会话已过期"); } });
  await assert.rejects(whoami(), { status: 401, message: "会话已过期" });
  assert.equal(send.mock.callCount(), 2);
});
