import assert from "node:assert/strict";
import { test } from "node:test";

import { generateKeyPair } from "jose";

import { type FakeTool, fakeService, fakeWard, startDeck } from "./fakes.ts";

const reads = { readOnlyHint: true };
const destroys = { readOnlyHint: false, destructiveHint: true };
const text = (value: unknown, isError?: boolean) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }], structuredContent: value as Record<string, unknown>, ...(isError && { isError }) });

const payments: FakeTool[] = [
  { name: "list_payments", description: "Lists the payments of an app, newest first.", annotations: reads, inputSchema: { type: "object", properties: { app_id: { type: "string" } }, required: ["app_id"] }, answer: (args) => text({ payments: [], asked: args }) },
  { name: "refund_payment", description: "Refunds a payment, in full or in part. The customer gets the money back.", annotations: destroys, inputSchema: { type: "object", properties: { payment_id: { type: "string" }, amount: { type: "string" } }, required: ["payment_id"] }, answer: () => text({ refunded: true }) },
  { name: "create_plan", description: "Creates a subscription plan.", annotations: { readOnlyHint: false } },
  { name: "sync_ledger", description: "Has no annotations." },
];
const accounts: FakeTool[] = [
  { name: "list_users", description: "Lists the accounts of an app.", annotations: reads },
  { name: "disable_user", description: "Stops an account from signing in and ends its sessions.", annotations: destroys },
];

async function standard(t: Parameters<typeof fakeWard>[0]) {
  const ward = await fakeWard(t);
  const till = await fakeService(t, payments);
  const iam = await fakeService(t, accounts);
  const coffer = await fakeService(t, [{ name: "list_grants", annotations: reads }]);
  const deck = await startDeck(t, ward.issuer, { ward: { upstream: iam.base }, till: { upstream: till.base + "/" }, coffer: { upstream: coffer.base, client_id: "machines" } });
  return { ward, till, iam, coffer, deck };
}

test("a client without a token learns where to sign in, for each endpoint", async (t) => {
  const { ward, deck } = await standard(t);
  for (const [path, resource] of [["/mcp", "Deck"], ["/mcp/coffer", "Deck: coffer"]]) {
    for (const method of ["POST", "GET"]) {
      const refused = await fetch(deck.origin + path, { method });
      assert.equal(refused.status, 401);
      const challenge = refused.headers.get("www-authenticate") ?? "";
      const metadata = /resource_metadata="([^"]+)"/.exec(challenge)?.[1];
      assert.equal(metadata, `${deck.origin}/.well-known/oauth-protected-resource${path}`);
      const response = await fetch(metadata);
      assert.equal(response.headers.get("access-control-allow-origin"), "*");
      assert.deepEqual(await response.json(), { resource: deck.origin + path, authorization_servers: [ward.issuer], bearer_methods_supported: ["header"], resource_name: resource });
    }
  }
  assert.equal((await (await fetch(deck.origin + "/.well-known/oauth-protected-resource")).json() as { resource: string }).resource, deck.origin + "/mcp");
  // till shares Deck's app, so it has no endpoint of its own.
  for (const path of ["/mcp/till", "/mcp/", "/.well-known/oauth-protected-resource/mcp/till", "/"]) assert.equal((await fetch(deck.origin + path)).status, 404, path);
  assert.equal((await fetch(deck.origin + "/healthz")).status, 200);
});

test("only ward's own access tokens for the app of the endpoint are taken", async (t) => {
  const { ward, till, deck } = await standard(t);
  const status = async (token: string, path = "/mcp", headers = {}) => (await fetch(deck.origin + path, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).status;
  const stranger = (await generateKeyPair("ES256")).privateKey;
  const bad = {
    "not a token": "nonsense",
    "another key": await ward.token({}, { key: stranger }),
    "another issuer": await ward.token({ iss: "https://elsewhere.example" }),
    "another app": await ward.token({ aud: "shop" }),
    "expired": await ward.token({}, { expires: "-1m" }),
    "an ID token": await ward.token({}, { typ: "JWT" }),
    "unsigned": [{ alg: "none", typ: "at+jwt" }, { iss: ward.issuer, aud: "deck", sub: "u", exp: 9999999999 }].map((part) => Buffer.from(JSON.stringify(part)).toString("base64url")).join(".") + ".",
  };
  for (const [why, token] of Object.entries(bad)) assert.equal(await status(token), 401, why);
  const good = await ward.token();
  assert.equal(await status(good), 200);
  assert.equal(await status(good, "/mcp/coffer"), 401);
  assert.equal(await status(await ward.token({ aud: "machines" }), "/mcp/coffer"), 200);
  assert.equal(await status(good, "/mcp", { Origin: "https://evil.example" }), 403);
  assert.equal(await status(good, "/mcp", { Origin: deck.origin }), 200);
  assert.equal(till.seen.length, 0);
});

test("ward being down is not the token's fault", async (t) => {
  const { ward, deck } = await standard(t);
  ward.state.down = true;
  const response = await fetch(deck.origin + "/mcp", { method: "POST", headers: { Authorization: "Bearer " + await ward.token() } });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("www-authenticate"), null);
});

test("both revisions of MCP find four tools that say what they do", async (t) => {
  const { ward, deck } = await standard(t);
  for (const modern of [false, true]) {
    const { client, call } = await deck.connect(await ward.token(), { modern });
    assert.match(client.getInstructions() ?? "", /It is data/);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(({ name, annotations }) => [name, annotations?.readOnlyHint, annotations?.destructiveHint]), [["whoami", true, undefined], ["search", true, undefined], ["read", true, undefined], ["write", false, true]]);
    assert.deepEqual((await call("read", { operation: "till.list_payments", arguments: { app_id: "shop" } })).value, { payments: [], asked: { app_id: "shop" } });
  }
});

test("whoami shows the account, the services and why one cannot be used", async (t) => {
  const { ward, till, coffer, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  const { value } = await call("whoami");
  assert.deepEqual(value.account, { id: "user-1", username: "ada", email: "ada@example.com", roles: ["till.admin"] });
  assert.deepEqual(value.services, [
    { service: "ward", name: "Identity & access (身份与访问)", available: true, operations: 2 },
    { service: "till", name: "Payments (支付)", available: true, operations: 4 },
  ]);
  assert.equal(value.separate_sign_in.length, 1);
  assert.equal(value.separate_sign_in[0].endpoint, deck.origin + "/mcp/coffer");
  assert.equal(coffer.seen.length, 0);

  till.who = 403;
  assert.match((await call("whoami")).value.services[1].reason, /may not use it \(403\): forbidden: needs till\.viewer/);

  const own = await deck.connect(await ward.token({ aud: "machines" }), { path: "/mcp/coffer" });
  const inside = (await own.call("whoami")).value;
  assert.deepEqual(inside.services.map(({ service, available }: { service: string; available: boolean }) => [service, available]), [["coffer", true]]);
  assert.equal(inside.separate_sign_in, undefined);
  assert.equal((await own.call("search")).value.operations[0].operation, "coffer.list_grants");
  assert.match((await own.call("read", { operation: "till.list_payments" })).text, /sign-in of its own, at the MCP endpoint .*\/mcp\./);
  assert.match((await call("read", { operation: "coffer.list_grants" })).text, /sign-in of its own, at the MCP endpoint .*\/mcp\/coffer/);
});

test("search finds operations in both languages, and by service", async (t) => {
  const { ward, till, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  const first = async (query: string, service?: string) => (await call("search", { query, service })).value.operations[0]?.operation;
  for (const query of ["refund a payment", "退款", "给客户退款", "give the customer money back", "till.refund_payment", "refund_payment"]) assert.equal(await first(query), "till.refund_payment", query);
  for (const query of ["封禁用户", "ban a user", "停用账号", "disable user"]) assert.equal(await first(query), "ward.disable_user", query);
  for (const query of ["查询支付记录", "payments"]) assert.equal(await first(query), "till.list_payments", query);
  for (const service of ["till", "Payments", "支付"]) assert.equal(await first("plan", service), "till.create_plan", service);
  for (const service of ["IAM", "身份", "ward"]) assert.deepEqual((await call("search", { service })).value.operations.map(({ operation }: { operation: string }) => operation), ["ward.disable_user", "ward.list_users"], service);

  const { value } = await call("search", { query: "退款", limit: 1 });
  assert.deepEqual(value.operations, [{ operation: "till.refund_payment", run_with: "write", destructive: true, description: payments[1].description, arguments: payments[1].inputSchema }]);
  assert.equal((await call("search", { query: "list payments", limit: 1 })).value.operations[0].run_with, "read");
  assert.match((await call("search", { query: "zzz" })).value.hint, /Nothing fits/);
  assert.match((await call("search", { service: "shop" })).text, /no service "shop"/);
  assert.match((await call("search", { service: "coffer" })).text, /\/mcp\/coffer/);
  assert.match((await call("search", { service: "mast" })).text, /not enabled/);
  // All of it came from one list.
  assert.equal(till.lists().length, 1);
});

test("read runs what is read-only and nothing else", async (t) => {
  const { ward, till, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  for (const operation of ["till.refund_payment", "till.create_plan", "till.sync_ledger"]) {
    const { text, isError } = await call("read", { operation });
    assert.ok(isError);
    assert.match(text, /not read-only.*Use write/);
  }
  assert.equal(till.calls().length, 0);
  const { result } = await call("write", { operation: "till.refund_payment", arguments: { payment_id: "p1" } });
  assert.deepEqual(result.structuredContent, { refunded: true });
  assert.deepEqual(till.calls().map(({ tool, args }) => [tool, args]), [["refund_payment", { payment_id: "p1" }]]);
  for (const operation of ["refund_payment", "shop.list", "till.refund"]) assert.ok((await call("write", { operation })).isError);
  assert.match((await call("write", { operation: "till.refund" })).text, /Close to it: till\.refund_payment/);
});

test("what a service answers passes as it is, errors too", async (t) => {
  const { ward, till, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  const conflict = { error: { code: "revision_conflict", message: "changed meanwhile", fields: { revision: "is 4" } } };
  till.tools = [{ ...payments[1], outputSchema: { type: "object", required: ["never"] }, answer: () => text(conflict, true) }, { name: "list_plans", annotations: reads, answer: () => ({ content: [{ type: "text", text: "一" }, { type: "text", text: "二" }] }) }];
  const { result } = await call("write", { operation: "till.refund_payment", arguments: {} });
  assert.deepEqual({ content: result.content, structuredContent: result.structuredContent, isError: result.isError }, text(conflict, true));
  assert.deepEqual((await call("read", { operation: "till.list_plans" })).result.content, [{ type: "text", text: "一" }, { type: "text", text: "二" }]);
  // A result that breaks the tool's own schema was still a change that ran.
  till.tools[0].answer = () => text({ refunded: true });
  assert.deepEqual((await call("write", { operation: "till.refund_payment" })).value, { refunded: true });
  // Protocol errors: one that says the call never ran, and one that does not.
  till.before = ({ rpc }, _req, res) => rpc === "tools/call" && (res.setHeader("Content-Type", "application/json").end(JSON.stringify({ jsonrpc: "2.0", id: 0, error: { code: -32602, message: "payment_id is required", data: { field: "payment_id" } } })), true);
  const invalid = await call("write", { operation: "till.refund_payment" });
  assert.match(invalid.text, /-32602\): payment_id is required \{"field":"payment_id"\}$/);
  till.before = ({ rpc }, _req, res) => rpc === "tools/call" && (res.setHeader("Content-Type", "application/json").end(JSON.stringify({ jsonrpc: "2.0", id: 0, error: { code: -32603, message: "internal error" } })), true);
  assert.match((await call("write", { operation: "till.refund_payment" })).text, /internal error\nWhether the change was made is unknown/);
});

test("a call may carry a plugin with its files", async (t) => {
  const ward = await fakeWard(t);
  const till = await fakeService(t, payments);
  const deck = await startDeck(t, ward.issuer, { till: { upstream: till.base } }, {}, { listMs: 10_000, callMs: 10_000 });
  const token = await ward.token();
  const { call } = await deck.connect(token);
  // berth takes 6 MiB, which is more than the SDK's own limit.
  const files = "A".repeat(6 * 1024 * 1024);
  assert.equal((await call("write", { operation: "till.create_plan", arguments: { files } })).text, "done");
  assert.equal((till.calls()[0].args as { files: string }).files.length, files.length);
  const over = await fetch(deck.origin + "/mcp", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "A".repeat(8 * 1024 * 1024) });
  assert.equal(over.status, 413);
});

test("a service that is down or slow does not hold up the others", async (t) => {
  const { ward, iam, till, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  till.before = () => true;
  const began = Date.now();
  const { value } = await call("search", { query: "list" });
  assert.ok(Date.now() - began < 2_000);
  assert.equal(value.operations[0].operation, "ward.list_users");
  assert.deepEqual(value.unavailable, [{ service: "till", reason: "it did not answer in time" }]);
  // The next one does not wait for it again.
  const asked = till.seen.length;
  assert.equal((await call("search", { query: "list" })).value.unavailable.length, 1);
  assert.match((await call("write", { operation: "till.refund_payment" })).text, /cannot be used now.*Nothing was run/);
  assert.equal(till.calls().length, 0);
  assert.equal(till.seen.length, asked);
  const who = (await call("whoami")).value.services;
  assert.deepEqual(who.map(({ service, available }: { service: string; available: boolean }) => [service, available]), [["ward", true], ["till", false]]);
  assert.ok((await call("read", { operation: "ward.list_users" })).result.content.length);
  assert.ok(iam.calls().length === 1);
});

test("services that are gone, too old or refuse the operator say so", async (t) => {
  const ward = await fakeWard(t);
  const old = await fakeService(t, []);
  old.before = ({ path }, _req, res) => path === "/console/mcp" && (res.writeHead(404).end("404 page not found\n"), true);
  const strict = await fakeService(t, []);
  strict.before = (_seen, _req, res) => (res.writeHead(401).end(JSON.stringify({ error: { code: "unauthenticated", message: "sign in again" } })), true);
  const proxy = await fakeService(t, []);
  proxy.before = (_seen, _req, res) => (res.writeHead(502).end("<html>Bad gateway</html>"), true);
  const deck = await startDeck(t, ward.issuer, { ward: { upstream: old.base }, till: { upstream: strict.base }, mast: { upstream: proxy.base }, bell: { upstream: "http://127.0.0.1:2" } });
  const { call } = await deck.connect(await ward.token());
  const { unavailable } = (await call("search")).value;
  assert.deepEqual(Object.fromEntries(unavailable.map(({ service, reason }: { service: string; reason: string }) => [service, reason])), {
    ward: "it does not know this address, so it may be an older version (404): 404 page not found",
    till: "it does not accept this sign-in (401): unauthenticated: sign in again",
    mast: "it answered with an error (502)",
    bell: "the connection to it failed (ECONNREFUSED)",
  });
});

test("a write is sent once, whatever becomes of it", async (t) => {
  const { ward, till, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  await call("search");
  const unknown = {
    "no answer": () => true,
    "a lost connection": (_req: unknown, res: { destroy(): void }) => (res.destroy(), true),
    "an answer cut off": (_req: unknown, res: { writeHead(status: number, headers: object): { write(text: string): void }; destroy(): void }) => (res.writeHead(200, { "Content-Type": "application/json", "Content-Length": "500" }).write('{"jsonrpc"'), setTimeout(() => res.destroy(), 20), true),
    "a gateway's error": (_req: unknown, res: { writeHead(status: number): { end(): void } }) => (res.writeHead(504).end(), true),
    "no MCP": (_req: unknown, res: { end(text: string): void }) => (res.end("fine"), true),
    "a redirect": (_req: unknown, res: { writeHead(status: number, headers: object): { end(): void } }) => (res.writeHead(307, { Location: till.base + "/console/mcp" }).end(), true),
  };
  for (const [why, answer] of Object.entries(unknown)) {
    till.seen.length = 0;
    till.before = ({ rpc }, req, res) => rpc === "tools/call" && answer(req, res as never);
    const { text, isError } = await call("write", { operation: "till.refund_payment", arguments: { payment_id: "p1" } });
    assert.ok(isError, why);
    assert.match(text, /outcome of till\.refund_payment is unknown.*not retried.*read the current state/, why);
    assert.equal(till.calls().length, 1, why);
  }
  // A refusal is no such thing: nothing ran.
  till.seen.length = 0;
  till.before = ({ rpc }, _req, res) => rpc === "tools/call" && (res.writeHead(403).end(JSON.stringify({ message: "no" })), true);
  assert.match((await call("write", { operation: "till.refund_payment" })).text, /till did not run till\.refund_payment: .*\(403\): no/);
  assert.equal(till.calls().length, 1);
  till.before = ({ rpc }) => rpc === "tools/call";
  assert.match((await call("read", { operation: "till.list_payments" })).text, /gave no result.*can be run again/);
});

test("a service gets the operator's request as it came, and only the service does", async (t) => {
  const { ward, till, iam, deck } = await standard(t);
  const elsewhere = await fakeService(t, payments);
  const token = await ward.token();
  const { call } = await deck.connect(token, { headers: { "Accept-Language": "zh-CN", "X-Forwarded-For": "203.0.113.7", Cookie: "session=1" } });
  await call("read", { operation: "till.list_payments", arguments: { app_id: "secret-argument" } });
  const { headers } = till.calls()[0];
  assert.equal(headers.authorization, "Bearer " + token);
  assert.equal(headers["user-agent"], "deck-mcp (claude-code/2.1)");
  assert.equal(headers["x-forwarded-for"], "203.0.113.7, 127.0.0.1");
  assert.equal(headers["accept-language"], "zh-CN");
  for (const absent of ["cookie", "origin"]) assert.equal(headers[absent], undefined);
  // The newer revision names the client in every request.
  await (await deck.connect(token, { modern: true })).call("read", { operation: "till.list_payments" });
  assert.equal(till.calls()[1].headers["user-agent"], "deck-mcp (test-client)");

  // A service that sends the request elsewhere does not send the token there.
  for (const status of [302, 307, 308]) {
    till.before = (_seen, _req, res) => (res.writeHead(status, { Location: elsewhere.base + "/console/mcp" }).end(), true);
    await call("whoami");
    await call("read", { operation: "till.list_payments" });
    await call("write", { operation: "till.refund_payment" });
  }
  assert.equal(elsewhere.seen.length, 0);
  assert.ok(ward.state.asked.every((path) => path === "/.well-known/jwks.json"));
  assert.ok([...till.seen, ...iam.seen].every(({ path }) => ["/console/mcp", "/v1/me", "/v1/apps"].includes(path)));

  assert.ok(deck.logged.some((line) => line.includes('"operation":"till.list_payments"')));
  for (const secret of [token, token.split(".")[2], "secret-argument", "ada", "user-1"]) assert.ok(deck.logged.every((line) => !line.includes(secret)), secret);
});

test("the tools of a shared process show once, each under its service", async (t) => {
  const ward = await fakeWard(t);
  const mine = (service: string) => ({ "luminyra/service": service });
  const fleet = await fakeService(t, [
    { name: "list_agents", annotations: reads },
    { name: "get_crew", annotations: reads },
    { name: "list_processes", annotations: reads, _meta: mine("tide") },
    { name: "get_tug_snapshot", annotations: reads, _meta: mine("fleet") },
    { name: "list_leases", annotations: reads, _meta: mine("tug") },
  ]);
  const at = { upstream: fleet.base };
  const shown = async (services: Parameters<typeof startDeck>[2]) => {
    const deck = await startDeck(t, ward.issuer, services);
    const { call } = await deck.connect(await ward.token());
    return (await call("search", { limit: 100 })).value.operations.map(({ operation }: { operation: string }) => operation);
  };
  const all = ["crew.get_crew", "fleet.get_tug_snapshot", "fleet.list_agents", "tide.list_processes", "tug.list_leases"];
  assert.deepEqual(await shown({ fleet: at, crew: at, tide: at, tug: { upstream: fleet.base + "/" } }), all);
  assert.equal(fleet.lists().length, 1);
  // The same process by another address is asked again, and still shows once.
  assert.deepEqual(await shown({ fleet: at, crew: { upstream: fleet.base.replace("127.0.0.1", "localhost") }, tide: at, tug: at }), all);
  // A service that Deck does not have stays out, where the tool tells.
  assert.deepEqual(await shown({ fleet: at }), ["fleet.get_crew", "fleet.get_tug_snapshot", "fleet.list_agents"]);
});

test("a tool that a service has just got is found", async (t) => {
  const { ward, till, deck } = await standard(t);
  const { call } = await deck.connect(await ward.token());
  await call("search");
  till.tools = [...payments, { name: "close_dispute", annotations: destroys }];
  assert.equal((await call("write", { operation: "till.close_dispute" })).text, "done");
  assert.equal(till.lists().length, 2);
});
