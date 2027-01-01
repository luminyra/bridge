import assert from "node:assert/strict";
import { test } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { Beacon, type Link, liveness, localTime, canExport, destinationProblem, eventProblem, type Campaign, submitted, timestamp } from "./api.ts";
import { archive, svg } from "./qr.ts";

test("Beacon uses the Ward session and selected app and environment, never cookies or a redirect", async (t) => {
  let expired = 0;
  const api = new Beacon({ server: "https://deck.example/api/beacon/", bearer: async () => "operator", expired: () => expired++ });
  const scope = { app_id: "app-1", env: "test" };
  const requests: Request[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    const req = new Request(url, options);
    requests.push(req);
    assert.equal(req.headers.get("Authorization"), "Bearer operator");
    assert.equal(req.credentials, "omit");
    assert.equal(req.redirect, "error");
    if (url.pathname.endsWith("/operator")) return Response.json({ error: "renew" }, { status: 401 });
    assert.equal(url.searchParams.get("app_id"), scope.app_id);
    assert.equal(url.searchParams.get("env"), scope.env);
    return Response.json({});
  });
  await api.summary(scope);
  await api.save(scope, "channels", { name: "Test" });
  await api.funnel(scope, { steps: ["event"], startTime: "2026-12-01T00:00:00Z", endTime: "2026-12-02T00:00:00Z", attribution: "first" });
  await assert.rejects(api.operator("app-2"), /renew/);
  assert.equal(expired, 1);
  assert.equal(new URL(requests.at(-1)!.url).searchParams.get("app_id"), "app-2");
  assert.deepEqual(
    requests.map((req) => [req.method, new URL(req.url).pathname]),
    ["summary", "channels", "funnel", "operator"].map((path, i) => [i === 1 || i === 2 ? "POST" : "GET", "/api/beacon/v1/admin/" + path]),
  );
  assert.deepEqual(await requests[1].json(), { name: "Test" });
  assert.equal((await requests[2].json()).attribution, "first");
});
test("QR archive uses safe, unique file names and row actions require eligible links", () => {
  const link: Link = {
    id: "a",
    code: "a",
    url: "https://go.example/r/a",
    campaign: "c",
    placement: "gate",
    name: "../../门口",
    shareable: true,
    status: "active",
    expires_at: "",
  };
  const campaign: Campaign = { id: "c", name: "Spring", status: "active", destination: "", goal: "", ends_at: "", starts_at: "" };
  assert.equal(canExport(link, [campaign]), true);
  assert.equal(canExport(link, [{ ...campaign, status: "paused" }]), false);
  assert.equal(canExport(link, [{ ...campaign, ends_at: "2020-01-01T00:00:00Z" }]), false);
  assert.equal(canExport(link, [{ ...campaign, starts_at: "2099-01-01T00:00:00Z" }]), false);
  assert.equal(canExport({ ...link, status: "revoked" }, [campaign]), false);
  assert.equal(canExport({ ...link, expires_at: "2020-01-01T00:00:00Z" }, [campaign]), false);
  const files = unzipSync(archive([link, link]));
  assert.equal(Object.keys(files).length, 2);
  for (const [name, data] of Object.entries(files)) {
    assert.doesNotMatch(name, /[/\\]|\.\./);
    assert.equal(strFromU8(data), svg(link.url));
    assert.notEqual(strFromU8(data), svg("https://go.example/r/b"));
  }
});
test("QR file names keep the code of links that share a long name", () => {
  const name = "春".repeat(70);
  const files = unzipSync(archive(["first-code", "second-code"].map((code) => ({ name, code, url: "https://go.example/r/" + code }))));
  assert.deepEqual(Object.keys(files).map((file) => file.replace(/春+/, "春")), ["1-春-first-code.svg", "2-春-second-code.svg"]);
});
test("an active link of a campaign that is not running has a reason", () => {
  const now = Date.parse("2027-01-01T00:00:00Z");
  assert.equal(liveness("active", "2027-01-02T00:00:00Z", "", now), "scheduled");
  assert.equal(liveness("active", "", "2027-01-01T00:00:00Z", now), "expired");
  assert.equal(liveness("active", "2026-01-01T00:00:00Z", "2028-01-01T00:00:00Z", now), "active");
  assert.equal(liveness("paused", "2027-01-02T00:00:00Z", "", now), "paused");
});
test("an instant left alone is saved as it was, also in the hour that daylight saving repeats", (t) => {
  const zone = process.env.TZ;
  t.after(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  process.env.TZ = "America/New_York";
  const saved = "2027-11-07T06:30:00Z";
  assert.equal(localTime(saved), "2027-11-07T01:30:00");
  assert.equal(submitted(localTime(saved), saved), saved);
  assert.equal(submitted("2027-11-08T01:30:00", saved), "2027-11-08T06:30:00.000Z");
  assert.equal(submitted("", saved), "");
  assert.equal(submitted("", undefined), "");
});
test("wall-clock inputs round trip to UTC including seconds; empty dates stay open", () => {
  const when = "2026-12-28T00:26:12.000Z";
  assert.equal(timestamp(localTime(when)), when);
  assert.equal(timestamp(localTime("")), "");
});

test("catalog requests bound the result and export walks every matching page with the same scope and filters", async (t) => {
  const scope = { app_id: "shop", env: "dev" };
  const api = new Beacon({ server: "https://deck.example/", bearer: async () => "token", expired: () => {} });
  const requests: URL[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    requests.push(url);
    const cursor = url.searchParams.get("cursor");
    return Response.json({ items: [{ id: cursor ? "two" : "one" }], next_cursor: cursor ? "" : "opaque+/=", active_count: 2 });
  });
  const criteria = { q: "summer & fall", campaign: "paid", placement: "stand", channel: "print" };
  const page = await api.catalog(scope, "placements", { id: "two", q: "" });
  assert.equal(page.next_cursor, "opaque+/=");
  assert.deepEqual(Object.fromEntries(requests[0].searchParams), { ...scope, kind: "placements", limit: "20", id: "two" });
  assert.deepEqual(page.related, { campaigns: [], channels: [], placements: [] });
  const links = await api.exportLinks(scope, criteria, new AbortController().signal);
  assert.deepEqual(
    links.map((link) => link.id),
    ["one", "two"],
  );
  assert.deepEqual(
    requests.slice(1).map((url) => Object.fromEntries(url.searchParams)),
    [
      { ...scope, kind: "links", limit: "100", ...criteria, active: "true" },
      { ...scope, kind: "links", limit: "100", ...criteria, active: "true", cursor: "opaque+/=" },
    ],
  );
  assert.ok(requests.every((url) => url.pathname === "/v1/admin/catalog"));
});

test("a write invalidates scoped catalog pages and summary without expiring another app", async (t) => {
  const api = new Beacon({ server: "https://deck.example/", bearer: async () => "token", expired: () => {} });
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const scope = { app_id: "shop", env: "dev" };
  const keys = [
    ["beacon", scope, "catalog", "campaigns"],
    ["beacon", scope, "summary"],
    ["beacon", { ...scope, app_id: "notes" }, "summary"],
  ];
  for (const key of keys) api.client.setQueryData(key, {});
  await api.save(scope, "campaigns", { name: "Spring" });
  assert.deepEqual(
    keys.map((key) => api.client.getQueryState(key)?.isInvalidated),
    [true, true, false],
  );
  api.client.clear();
});

test("invitation management keeps app, environment, cursor and one-time codes separate", async (t) => {
  const api = new Beacon({ server: "https://deck.example/api/beacon/", bearer: async () => "operator", expired: () => {} });
  const scope = { app_id: "shop", env: "dev" };
  const calls: Request[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    calls.push(new Request(url, options));
    assert.equal(url.searchParams.get("app_id"), scope.app_id);
    assert.equal(url.searchParams.get("env"), scope.env);
    return Response.json(options.method === "POST" ? { batchId: "a", items: [{ code: "fixture" }] } : { items: [] });
  });
  const spec = { count: 1, maxUses: 3, inviterId: "u", expiresAt: "2030-05-01T00:00:00Z" };
  const batch = await api.issue(scope, spec);
  assert.equal(batch.items[0].code, "fixture");
  assert.equal(api.client.getQueryCache().getAll().length, 0);
  assert.deepEqual(await calls[0].json(), spec);
  await api.invitations(scope, "a", "next+/=");
  await api.redemptions(scope, "invite/1", "older");
  await api.revoke(scope, "invite/1");
  assert.deepEqual(calls.map((req) => [req.method, new URL(req.url).pathname]), [
    ["POST", "/api/beacon/v1/admin/invitations"],
    ["GET", "/api/beacon/v1/admin/invitations"],
    ["GET", "/api/beacon/v1/admin/invitations/invite%2F1/redemptions"],
    ["POST", "/api/beacon/v1/admin/invitations/invite%2F1/revoke"],
  ]);
  assert.deepEqual(Object.fromEntries(new URL(calls[1].url).searchParams), { ...scope, batchId: "a", cursor: "next+/=", limit: "50" });
  assert.equal(new URL(calls[2].url).searchParams.get("cursor"), "older");
  assert.deepEqual(await calls[3].json(), {});
});

test("a change that failed reads the lists again, and another try goes under the same key", async (t) => {
  const api = new Beacon({ server: "https://deck.example/", bearer: async () => "token", expired: () => {} });
  const scope = { app_id: "shop", env: "dev" };
  const keys: (string | null)[] = [];
  t.mock.method(globalThis, "fetch", async (_url: URL, options: RequestInit) => {
    keys.push(new Headers(options.headers).get("Idempotency-Key"));
    throw new TypeError("connection lost");
  });
  for (const [list, change] of [
    [["beacon", scope, "catalog", "channels"], () => api.save(scope, "channels", { name: "Print" }, "key-1")],
    [["beacon", scope, "invitations", "list"], () => api.issue(scope, { count: 1, maxUses: 1 }, "key-2")],
  ] as const) {
    api.client.setQueryData(list, {});
    await assert.rejects(change(), /connection lost/);
    assert.equal(api.client.getQueryState(list)?.isInvalidated, true);
  }
  await assert.rejects(api.save(scope, "channels", { id: "a", name: "Print" }));
  assert.deepEqual(keys, ["key-1", "key-2", null]);
  api.client.clear();
});

test("saving settings sends the whole rules with the revision that was read, and tells which campaigns are in the way", async (t) => {
  const api = new Beacon({ server: "https://deck.example/", bearer: async () => "token", expired: () => {} });
  const scope = { app_id: "shop", env: "dev" };
  const campaigns = [{ id: "c1", name: "Spring", destination: "https://shop.example/" }];
  const bodies: unknown[] = [];
  let status = 200;
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(url.pathname, "/v1/admin/settings");
    assert.equal(url.searchParams.get("app_id"), "shop");
    bodies.push(JSON.parse(String(options.body)));
    return status === 200 ? Response.json({}) : Response.json({ error: "destination in use", campaigns }, { status });
  });
  const keys = [
    ["beacon", scope, "settings"],
    ["operator", undefined, "shop"],
    ["beacon", { ...scope, app_id: "notes" }, "settings"],
  ];
  for (const key of keys) api.client.setQueryData(key, {});
  const rules = { destinations: ["https://shop.example/new"], attribution: "last" as const, window_days: 30, events: [], conversions: [] };
  await api.saveSettings(scope, rules, "4");
  assert.deepEqual(bodies, [{ ...rules, revision: "4" }]);
  assert.deepEqual(
    keys.map((key) => api.client.getQueryState(key)?.isInvalidated),
    [true, true, false],
  );
  status = 409;
  await assert.rejects(api.saveSettings(scope, rules, "4"), (error: Error & { status?: number; campaigns?: unknown }) => {
    assert.equal(error.status, 409);
    assert.deepEqual(error.campaigns, campaigns);
    return true;
  });
  api.client.clear();
});

test("the console refuses the landing pages and events that Beacon would", () => {
  assert.equal(destinationProblem("https://shop.example/start"), undefined);
  for (const page of ["http://shop.example/", "//shop.example/", "shop.example", "https://", "javascript:alert(1)"]) assert.equal(destinationProblem(page), "https", page);
  for (const page of ["https://shop.example/?next=x", "https://shop.example/#a", "https://user@shop.example/", "https://shop.example\\evil", "https://shop.example/a b"]) assert.equal(destinationProblem(page), "parts", page);
  assert.equal(destinationProblem("https://shop.example/" + "x".repeat(2000)), "long");
  assert.equal(eventProblem(["landing"], ["paid"]), undefined);
  assert.deepEqual(eventProblem(["login"], []), { kind: "reserved", name: "login" });
  assert.deepEqual(eventProblem(["paid"], ["paid"]), { kind: "both", name: "paid" });
  assert.deepEqual(eventProblem(["Paid"], []), { kind: "name", name: "Paid" });
  assert.deepEqual(eventProblem(Array.from({ length: 51 }, (_, i) => "e" + i), []), { kind: "many" });
});
