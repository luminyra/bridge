import assert from "node:assert/strict";
import test from "node:test";
import { Berth, authorizationURL, canManageInstall, failure, segment, type Install } from "./api.ts";

const connection = { server: "https://deck.invalid/svc/berth/", bearer: async () => "test-token", expired: () => assert.fail("unexpected 401") };
test("install updates preserve large revisions, scope the URL and send only changes", async (t) => {
  const api = new Berth(connection);
  const install = { id: "i?1", revision: "10995116277760003", ownerId: "owner" } as Install;
  t.mock.method(globalThis, "fetch", async (url: URL, req: RequestInit) => {
    assert.equal(url.href, connection.server + "v1/installs/i%3F1");
    assert.equal(req.method, "PATCH");
    assert.equal(req.redirect, "error");
    assert.equal(req.credentials, "omit");
    assert.equal(new Headers(req.headers).get("authorization"), "Bearer test-token");
    assert.deepEqual(JSON.parse(String(req.body)), { revision: install.revision, agents: { demo: false }, clearAgents: ["old"] });
    return new Response(null, { status: 204 });
  });
  await api.updateInstall(install, { agents: { demo: false }, clearAgents: ["old"] });
});
test("failed invocation is reported even on HTTP success, including app decisions", async (t) => {
  const api = new Berth(connection);
  t.mock.method(globalThis, "fetch", async (url: URL, req: RequestInit) => {
    const data = JSON.parse(String(req.body));
    assert.equal(url.href, connection.server + (data.decidedBy ? "v1/console/app/" : "v1/") + "approvals/a:decide");
    assert.equal(data.approve, true);
    return Response.json({ state: "APPROVAL_STATE_FAILED", reason: "An agent wants to run it.", resultJson: '{"content":[{"type":"text","text":"invocation failed"}],"isError":true}' });
  });
  await assert.rejects(api.decide("a", true, ""), /invocation failed/);
  await assert.rejects(api.decide("a", true, "", "owner"), /^Error: invocation failed$/);
});
test("credentials never echo the error body and only 401 expires the session", async (t) => {
  let count = 0;
  const api = new Berth({ ...connection, expired: () => count++ });
  t.mock.method(globalThis, "fetch", async (url: URL) =>
    Response.json({ detail: "private value" }, { status: url.href.endsWith("/token") ? 403 : 401 }),
  );
  await assert.rejects(api.request("installs/i/credentials/token", "PUT", { value: "private value" }), { message: "HTTP 403" });
  assert.equal(count, 0);
  await assert.rejects(api.listInstalls(), { message: "private value" });
  assert.equal(count, 1);
});
test("path segments and OAuth redirect schemes are constrained", () => {
  for (const id of ["", ".", ".."]) assert.throws(() => segment(id));
  assert.equal(segment("a/b?"), "a%2Fb%3F");
  for (const url of ["javascript:alert(1)", "http://remote.invalid/", "data:text/plain,a", "/local"]) assert.throws(() => authorizationURL(url));
  for (const url of ["https://id.invalid/auth", "http://localhost:8000/start"]) assert.equal(authorizationURL(url), url);
});
test("protobuf responses with omitted repeated fields produce empty lists", async (t) => {
  const api = new Berth(connection);
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  assert.deepEqual(await api.listInstalls(), []);
  assert.deepEqual((await api.approvalPage({ scope: "pending", limit: 50 })).items, []);
  assert.deepEqual(await api.listTools("i"), []);
});

test("personal grants and organization grants use different ownership checks", () => {
  const me = { appId: "app", userId: "alice", operator: true, admin: true, organizationId: "team" };
  const personal = { scope: "SCOPE_USER", ownerId: "alice" };
  const org = { scope: "SCOPE_ORG", ownerId: "team" };
  assert.equal(canManageInstall(personal, me), true);
  assert.equal(canManageInstall({ ...personal, ownerId: "bob" }, me), false);
  assert.equal(canManageInstall(org, me), false);
  assert.equal(canManageInstall(org), false);
  for (const role of ["owner", "admin"]) {
    const manager = { ...me, organizationRoles: [role] };
    assert.equal(canManageInstall(org, manager), true);
    assert.equal(canManageInstall({ ...org, ownerId: "other" }, manager), false);
  }
});

test("a failure without a readable result falls back to the state", () => {
  for (const resultJson of [undefined, "", "null", "{}", '{"content":[{"type":"image"}]}']) assert.equal(failure({ state: "APPROVAL_STATE_FAILED", resultJson }), "APPROVAL_STATE_FAILED");
});
