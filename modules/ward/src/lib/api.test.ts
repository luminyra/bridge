import assert from "node:assert/strict";
import test from "node:test";

import { account, ApiError, connect, me } from "./api.ts";
import { i18n } from "./text.ts";
import { SessionOver } from "./ward.ts";

const connection = {
  server: "https://gateway.invalid/ward/",
  ward: { issuer: "https://issuer.invalid", client_id: "console" },
  bearer: async () => "operator",
  expired: () => assert.fail("the query client handles expiration"),
};

test("Ward account requests use the operator session, app scope and current locale", async (t) => {
  connect(connection);
  await i18n.init({ lng: "zh", resources: {} });
  const requests: [string, string, unknown][] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.get("Authorization"), "Bearer operator");
    assert.equal(headers.get("X-Ward-App"), "console");
    assert.equal(headers.has("X-Ward-For-App"), false);
    assert.equal(headers.get("Accept-Language"), i18n.language === "zh" ? "zh-CN" : "en");
    assert.equal(init.credentials, "omit");
    assert.equal(url.origin, "https://gateway.invalid");
    requests.push([init.method!, url.pathname + url.search, init.body && JSON.parse(String(init.body))]);
    switch (url.pathname) {
      case "/ward/v1/me": return Response.json({ userId: "operator" });
      case "/ward/v1/me/factors": return Response.json({ totp: true });
      case "/ward/v1/me:enrollTotp": return Response.json({ secret: "sample", uri: "otpauth://sample" });
      case "/ward/v1/me:confirmTotp": return Response.json({ codes: ["sample"] });
      case "/ward/v1/me/events": return Response.json({ events: [{ type: "login" }] });
      case "/ward/v1/me/sessions": return Response.json({ sessions: [{ sessionId: "a/b" }] });
      default: return new Response(null, { status: 204 });
    }
  });

  assert.equal((await me()).displayName, "");
  await i18n.changeLanguage("en");
  assert.equal((await account.factors()).totp, true);
  assert.equal((await account.enrollTotp("sample")).secret, "sample");
  assert.deepEqual(await account.confirmTotp("123456"), ["sample"]);
  await account.disableTotp("sample");
  await account.changePassword("old", "new");
  assert.equal((await account.events())[0].userAgent, "");
  const [session] = await account.sessions();
  assert.equal(session.current, false);
  await account.revokeSession(session.sessionId);
  await account.revokeAllSessions();
  assert.deepEqual(requests, [
    ["GET", "/ward/v1/me", undefined],
    ["GET", "/ward/v1/me/factors", undefined],
    ["POST", "/ward/v1/me:enrollTotp", { password: "sample" }],
    ["POST", "/ward/v1/me:confirmTotp", { code: "123456" }],
    ["POST", "/ward/v1/me:disableTotp", { password: "sample" }],
    ["POST", "/ward/v1/me:changePassword", { currentPassword: "old", newPassword: "new" }],
    ["GET", "/ward/v1/me/events?pageSize=20", undefined],
    ["GET", "/ward/v1/me/sessions", undefined],
    ["POST", "/ward/v1/me/sessions/a%2Fb:revoke", {}],
    ["POST", "/ward/v1/me/sessions:revokeAll", {}],
  ]);
});

test("Ward account failures keep the console's status and localized explanation", async (t) => {
  connect(connection);
  t.mock.method(globalThis, "fetch", async () => Response.json({ detail: "需要重新登录" }, { status: 401 }));
  await assert.rejects(me(), (error) => error instanceof ApiError && error.status === 401 && error.message === "需要重新登录");

  connect({ ...connection, bearer: async () => { throw new SessionOver("会话已过期"); } });
  await assert.rejects(account.sessions(), (error) => error instanceof ApiError && error.status === 401 && error.message === "会话已过期");
});

test("Ward rejects incomplete profile, enrollment and session responses", async (t) => {
  connect(connection);
  t.mock.method(globalThis, "fetch", async () => Response.json({ sessions: [{}] }));
  await assert.rejects(me(), { status: 502 });
  await assert.rejects(account.enrollTotp("sample"), { status: 502 });
  await assert.rejects(account.confirmTotp("123456"), { status: 502 });
  await assert.rejects(account.sessions(), { status: 502 });
});

test("Ward distinguishes empty lists, malformed replies and network failures", async (t) => {
  connect(connection);
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.deepEqual(await account.events(), []);
  assert.deepEqual(await account.sessions(), []);
  await assert.rejects(account.factors(), { status: 502 });
  fetch.mock.mockImplementation(async () => new Response("<html>proxy</html>"));
  await assert.rejects(me(), { status: 502 });
  fetch.mock.mockImplementation(async () => { throw new TypeError("offline"); });
  await assert.rejects(me(), { status: 0 });
});
