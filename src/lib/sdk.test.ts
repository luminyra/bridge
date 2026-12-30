import assert from "node:assert/strict";
import test from "node:test";
import { sdkFetch, sdkHttpOptions } from "./sdk.ts";

test("SDK transport adds the locale and expires a session on 401", async (t) => {
  let expired = 0;
  const options = sdkHttpOptions({
    server: "https://service.invalid/",
    bearer: async () => "user-token",
    expired: () => expired++,
  });
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    assert.equal(input.href, "https://service.invalid/v1/me");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer user-token");
    assert.ok(new Headers(init.headers).get("accept-language"));
    return new Response(null, { status: 401 });
  });

  const response = await options.fetch(new URL("https://service.invalid/v1/me"), {
    headers: { Authorization: "Bearer user-token" },
  });
  assert.equal(response.status, 401);
  assert.equal(expired, 1);
});

test("Deck-owned requests use user tokens and the SDK transport defaults", async (t) => {
  const options: RequestInit[] = [];
  t.mock.method(globalThis, "fetch", async (_input: URL, init: RequestInit) => {
    options.push(init);
    return Response.json({ ok: true });
  });
  await sdkFetch({ server: "https://service.invalid/", bearer: async () => "user-token", expired: () => {} }, "https://service.invalid/v1/items");
  const headers = new Headers(options[0].headers);
  assert.equal(headers.get("authorization"), "Bearer user-token");
  assert.ok(headers.get("accept-language"));
  assert.equal(options[0].credentials, "omit");
  assert.equal(options[0].redirect, "error");
  assert.equal(options[0].cache, "no-store");
});

test("only Ward session requests opt in to cookies, without expiring a bearer session", async (t) => {
  const connection = { server: "https://ward.invalid/", bearer: async () => "user", expired: () => assert.fail() };
  const init = { credentials: "include", headers: { "X-Ward-App": "deck" } } as const;
  const cookies: (RequestCredentials | undefined)[] = [];
  t.mock.method(globalThis, "fetch", async (_url: URL, options: RequestInit) => {
    cookies.push(options.credentials);
    return new Response(null, { status: 401 });
  });
  const ward = sdkHttpOptions(connection, { wardSession: true });
  await ward.fetch(connection.server, init);
  await ward.fetch(connection.server, { credentials: "include" });
  await sdkHttpOptions(connection).fetch(connection.server, init);
  assert.deepEqual(cookies, ["include", "omit", "omit"]);
});

test("SDK transport refuses service credentials", async () => {
  await assert.rejects(
    sdkFetch({ server: "https://service.invalid/", bearer: async () => "sk_secret", expired: () => {} }, "https://service.invalid/v1/items"),
    /Expected a user access token/,
  );
});

test("SDK transport refuses targets outside the configured service", async () => {
  const options = sdkHttpOptions({ server: "https://service.invalid/api/", bearer: async () => "user-token", expired: () => {} });
  await assert.rejects(options.fetch("https://other.invalid/api/items"), /Invalid service target/);
  await assert.rejects(options.fetch("https://service.invalid/other/items"), /Invalid service target/);
});

test("SDK transport keeps a Request body, auth and headers across language changes", async (t) => {
  let language = "en";
  let expired = 0;
  const server = "https://service.invalid/";
  const options = sdkHttpOptions({ server, bearer: async () => "user", expired: () => expired++ }, { language: () => language });
  const languages: (string | null)[] = [];
  t.mock.method(globalThis, "fetch", async (input: Request, init: RequestInit) => {
    const request = new Request(input, init);
    assert.equal(request.method, "POST");
    assert.equal(await request.text(), "change");
    assert.equal(request.headers.get("Authorization"), "Bearer user");
    assert.equal(request.headers.get("Idempotency-Key"), "once");
    assert.equal(request.credentials, "omit");
    languages.push(request.headers.get("Accept-Language"));
    return new Response(null, { status: 401 });
  });
  for (language of ["en", "zh", "en"]) {
    await options.fetch(new Request(server + "v1/me", {
      method: "POST", body: "change", credentials: "include",
      headers: { Authorization: "Bearer user", "Idempotency-Key": "once" },
    }));
  }
  assert.equal(expired, 3);
  assert.deepEqual(languages, ["en", "zh-CN", "en"]);
});
