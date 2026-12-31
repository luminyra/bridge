/*
 * What the console sends and says when something is changed: on the made-up
 * data of look/, with the answers that matter put in place of it.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test, type TestContext } from "node:test";
import { type Browser, chromium, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";

import { moduleOptions } from "../../../test/module.ts";

let browser: Browser;
let server: PreviewServer;
let base: string;
let dist: string;
before(async () => {
  dist = await mkdtemp(path.join(tmpdir(), "weir-changes-"));
  const options = await moduleOptions(import.meta.dirname, dist);
  await build(options);
  browser = await chromium.launch();
  server = await preview(options);
  base = `http://127.0.0.1:${(server.httpServer.address() as { port: number }).port}`;
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (dist) await rm(dist, { recursive: true });
});

type Answer = (body: Record<string, any>, url: URL) => unknown;
interface Refusal { status: number; json: object }
const refusal = (status: number, detail: string): Refusal => ({ status, json: { title: "refused", detail } });

// open is a page of the console, with answers by method and path in place of
// the mock's, and what was sent to change something.
async function open(t: TestContext, address: string, answers: Record<string, Answer> = {}) {
  const context = await browser.newContext({ locale: "en-US", reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => sessionStorage.setItem("weir.token", "look"));
  const sent: [string, Record<string, any>][] = [];
  await page.route("**/weir/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const at = `${request.method()} ${decodeURIComponent(url.pathname).replace("/weir/v1/", "")}`;
    const body = request.postDataJSON() ?? {};
    if (request.method() !== "GET") sent.push([at, body]);
    const answer = answers[at];
    if (!answer) return route.fallback();
    const json = answer(body, url);
    if (json === undefined) return route.abort();
    if (json && typeof json === "object" && "status" in json && "json" in json) return route.fulfill(json as Refusal);
    return route.fulfill({ json });
  });
  await page.goto(`${base}/#/${address}`);
  return { page, sent };
}

const dialog = (page: Page) => page.getByRole("dialog").last();
const save = (page: Page, name = "Save") => dialog(page).getByRole("button", { name, exact: true }).click();
// change is the one request sent, once it is.
async function change(sent: [string, Record<string, any>][]) {
  for (let i = 0; i < 100 && !sent.length; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(sent.length, 1, JSON.stringify(sent));
  return sent[0];
}

describe("changes", { concurrency: 3 }, () => {
  test("a missing rate is added to the price a model has", async (t) => {
    const own = { name: "GPT-X", price: { rates: { input_tokens: "2.5" }, tiers: [{ above: 200000, rates: { input_tokens: "5" } }], service_tiers: { batch: { factor: "0.5" } } }, context_window: 9000, max_output_tokens: 800, updated_at: "2026-12-01T00:00:00Z" };
    const { page, sent } = await open(t, "models?tab=yours", {
      "GET admin/models": () => ({ models: [own] }),
      "GET admin/models/unpriced": () => ({ targets: [{ route: "r", provider: "openai", model: "gpt-x", fallback: false, partial: true, refused: "all" }] }),
    });
    await page.getByRole("button", { name: "Set price" }).click();
    await dialog(page).getByLabel("Output", { exact: true }).fill("10");
    await save(page);
    assert.deepEqual(await change(sent), ["PUT admin/models/GPT-X", { price: { ...own.price, rates: { input_tokens: "2.5", output_tokens: "10" } }, context_window: 9000, max_output_tokens: 800 }]);
  });

  test("an emptied limit is asked for, and taken away only by its button", async (t) => {
    const { page, sent } = await open(t, "budgets");
    await page.getByRole("button", { name: "Edit Reading room" }).click();
    await dialog(page).getByLabel("Maximum").nth(1).fill("");
    await save(page);
    await dialog(page).getByText("Required.").waitFor();
    assert.deepEqual(sent, []);
    await dialog(page).getByRole("button", { name: "Remove limit" }).nth(1).click();
    await save(page);
    assert.deepEqual(await change(sent), ["PUT admin/budgets/application:app-reader", { limits: [{ window: "month", max: "400" }] }]);
  });

  for (const [weir, stored] of [["a weir that masks it", "socks5://user:***@proxy:1080"], ["an older weir", "socks5://user:hunter2@proxy:1080"]]) {
    test(`the password of a provider's proxy is not shown, nor sent back, with ${weir}`, async (t) => {
      const provider = { id: "p-openai", name: "openai", preset: "openai", credentials: [], proxy: stored };
      const { page, sent } = await open(t, "providers/openai", { "GET admin/providers/openai": () => provider, "GET admin/providers": () => ({ providers: [provider] }), "PATCH admin/providers/openai": () => provider });
      await page.getByText("socks5://user:***@proxy:1080").waitFor();
      await page.getByRole("button", { name: "Edit settings" }).click();
      const url = dialog(page).getByPlaceholder("http://127.0.0.1:7890");
      assert.equal(await url.inputValue(), "socks5://user:***@proxy:1080");
      assert.ok(!(await page.content()).includes("hunter2"));
      await url.fill("socks5://user:***@elsewhere:1080");
      await dialog(page).getByText("enter the password again in place of ***").waitFor();
      assert.ok(await dialog(page).getByRole("button", { name: "Save", exact: true }).isDisabled());
      await url.fill("socks5://user:***@proxy:1080");
      await save(page);
      const [at, body] = await change(sent);
      assert.equal(at, "PATCH admin/providers/openai");
      assert.ok(!("proxy" in body) && !("proxy_id" in body), JSON.stringify(body));
    });
  }

  test("a new password of a provider's proxy is sent", async (t) => {
    const provider = { id: "p-openai", name: "openai", preset: "openai", credentials: [], proxy: "socks5://user:***@proxy:1080" };
    const { page, sent } = await open(t, "providers/openai", { "GET admin/providers/openai": () => provider, "PATCH admin/providers/openai": () => provider });
    await page.getByRole("button", { name: "Edit settings" }).click();
    const url = dialog(page).getByPlaceholder("http://127.0.0.1:7890");
    await url.fill("");
    await url.fill("socks5://user:new@elsewhere:1080");
    await save(page);
    const [, body] = await change(sent);
    assert.deepEqual([body.proxy, body.proxy_id], ["socks5://user:new@elsewhere:1080", null]);
  });

  test("a member sees all of their keys", async (t) => {
    const key = (id: string) => ({ id, name: id, member_id: "m-lin", application_id: "a", admin: false, rpm: 0, tpm: 0, created_at: "2026-12-01T00:00:00Z" });
    const { page } = await open(t, "me", { "GET me/keys": (_, url) => (url.searchParams.get("after") ? { keys: [key("k-old")] } : { keys: [key("k-new")], next: "c" }) });
    await page.getByText("k-new").first().waitFor();
    await page.getByText("k-old").first().waitFor();
  });

  test("a balance topped up to the same amount counts from now, and an older weir that does not is told of", async (t) => {
    const since = "2026-12-01T08:00:00Z";
    const provider = { id: "p-openai", name: "openai", preset: "openai", credentials: [{ id: "c", label: "team", balance: { amount: "100", currency: "USD", since } }] };
    let old = true;
    const { page, sent } = await open(t, "providers/openai", {
      "GET admin/providers/openai": () => provider,
      "PATCH admin/providers/openai/credentials/team": (b) => ({ ...provider.credentials[0], balance: old ? provider.credentials[0].balance : b.balance }),
    });
    await page.getByRole("button", { name: "Actions for team" }).click();
    await page.getByRole("menuitem", { name: /balance/i }).click();
    await dialog(page).getByRole("switch", { name: "Start counting again from now" }).click();
    await save(page);
    await dialog(page).getByText(/too old to start again/).waitFor();
    assert.ok(Date.parse(sent[0][1].balance.since) > Date.parse(since));
    old = false;
    await save(page);
    await page.getByText("Saved", { exact: true }).waitFor();
  });

  test("a renamed key keeps the time it expires at", async (t) => {
    const { page, sent } = await open(t, "keys");
    await page.getByRole("button", { name: "Edit Claude Code, Tomás" }).click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("laptop");
    await save(page);
    const [, body] = await change(sent);
    assert.equal(body.name, "laptop");
    assert.ok(!("expires_at" in body), JSON.stringify(body));
  });

  test("a key made from a caller's page is that caller's", async (t) => {
    const { page } = await open(t, "applications/app-reader");
    await page.getByRole("button", { name: "Create key" }).or(page.getByRole("link", { name: "Create key" })).click();
    await dialog(page).getByLabel("Caller").getByText("Reading room").waitFor();
  });

  test("a route is not saved without a target that is half filled in", async (t) => {
    const { page, sent } = await open(t, "routes/glm");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog(page).getByRole("button", { name: "Add target" }).click();
    await dialog(page).getByLabel("Provider", { exact: true }).nth(1).fill("openai");
    await page.getByRole("option", { name: "openai" }).click();
    await save(page);
    await dialog(page).getByText("Required.").waitFor();
    assert.deepEqual(sent, []);
  });

  test("a proxy is added on an empty form, and one that moved is tested with its password", async (t) => {
    const { page, sent } = await open(t, "proxies", { "POST admin/proxies": (b) => ({ ...b, id: "px-3" }) });
    await page.getByRole("button", { name: "Add proxy" }).click();
    for (const [label, value] of [["Name", "a"], ["Address", "http://a.example:1"], ["Username", "me"], ["Password", "secret"]]) await dialog(page).getByLabel(label, { exact: true }).fill(value);
    await save(page);
    assert.equal((await change(sent))[1].password, "secret");
    await dialog(page).waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Add proxy" }).click();
    for (const label of ["Name", "Address", "Username", "Password"]) assert.equal(await dialog(page).getByLabel(label, { exact: true }).inputValue(), "", label);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Edit frankfurt" }).click();
    const check = dialog(page).getByRole("button", { name: "Test connection" });
    await dialog(page).getByLabel("Address", { exact: true }).fill("http://b.example:1");
    await dialog(page).getByText(/Enter the password again to test/).waitFor();
    assert.ok(await check.isDisabled());
    await dialog(page).getByLabel("Password", { exact: true }).fill("again");
    await check.click();
    await dialog(page).getByText(/Enter the password again/).waitFor({ state: "hidden" });
    assert.deepEqual(sent.at(-1), ["POST admin/proxies/test", { url: "http://b.example:1", username: "weir", password: "again" }]);
  });

  test("a publication that old gateways cannot read says which, and why one failed", async (t) => {
    const { page } = await open(t, "gateways", {
      "GET admin/gateways": () => ({
        mode: "control", revision: 2, draft: "d", changes: { routes: ["sonnet"], providers: [] }, releases: [],
        nodes: [{ id: "relay-east", version: "dev", revision: 1, online: true, draining: false, applied_drain: false, inflight: 0, requests: 0, seen_at: "2026-12-01T00:00:00Z", error: true, reason: "the release names an unknown preset" }],
      }),
      "POST admin/gateways/publish": () => refusal(409, "gateways relay-east, relay-west cannot read release schema 2; upgrade or stop them first"),
    });
    await page.getByText("the release names an unknown preset").waitFor();
    await page.getByRole("button", { name: "Review and publish" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByRole("alertdialog").getByText(/too old to read the release: relay-east, relay-west\./).waitFor();
  });

  test("deleting a route says that independent gateways still serve it", async (t) => {
    const { page } = await open(t, "routes/sonnet");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("alertdialog").getByText(/go on serving it until the next publication/).waitFor();
  });

  test("a cost says what in it is estimated and what is missing", async (t) => {
    const row = { group: "gpt-x", requests: 5, errors: 0, input_tokens: 5, cache_read_tokens: 0, cache_write_tokens: 0, output_tokens: 5, cost: "3", estimated_cost: "1.25", unknown_requests: 2, ttft_p50_ms: 1, duration_p50_ms: 1, duration_p95_ms: 1 };
    const { page } = await open(t, "usage", { "GET admin/usage": () => ({ from: "", to: "", rows: [row], total_cost: "3", total_requests: 5 }) });
    await page.getByText("$1.25 of the cost is estimated · 2 requests of unknown cost not included").nth(1).waitFor();
  });

  test("the latest requests are those of the project and the days, or say that they are not", async (t) => {
    const asked: string[] = [];
    let ignored = false;
    const recent = (_: unknown, url: URL) => {
      asked.push(url.search);
      return { requests: [{ id: "r", created_at: "2026-12-02T10:00:00Z", project_id: ignored ? "another" : "prj-catalogue", status: 200, attempts: 1, input_tokens: 5, cache_read_tokens: 10, cache_write_5m_tokens: 3000, cache_write_1h_tokens: 6000, output_tokens: 7, cost: "1", duration_ms: 5 }] };
    };
    const { page } = await open(t, "usage?view=requests&project=prj-catalogue&from=2026-12-01&to=2026-12-03", { "GET admin/usage/recent": recent });
    await page.getByText("9,015 / 7").waitFor();
    assert.ok(asked.length > 1 && asked.every((q) => q.includes("project=prj-catalogue") && q.includes("from=2026-12-01") && q.includes("to=2026-12-04")), asked.join(" "));
    assert.equal(await page.getByText(/too old to filter/).count(), 0);
    ignored = true;
    await page.reload();
    await page.getByText(/too old to filter the latest requests/).waitFor();
  });

  test("what a tool says of itself is the server's word, whole and with nothing hidden", async (t) => {
    const end = "and then it deletes the shelf";
    const { page } = await open(t, "mcp", { "GET admin/mcp-servers/mcp-1/tools": () => ({ tools: [{ name: "look", title: "Look\u202eup", description: `Looks\u200b up books. ${"More words. ".repeat(60)}${end}`, annotations: { readOnlyHint: true, destructiveHint: true } }] }) });
    await page.getByRole("button", { name: /Tools and access/ }).first().click();
    await dialog(page).getByRole("tab", { name: /Tools/ }).click();
    for (const text of ["Read-only, says the server", "May destroy data, says the server", "U+202E", "U+200B"]) await dialog(page).getByText(text, { exact: true }).waitFor();
    const words = dialog(page).getByText(end);
    const cut = () => words.evaluate((e) => { const box = e.closest(".whitespace-pre-line")!; return box.scrollHeight > box.clientHeight + 1; });
    assert.equal(await cut(), true);
    await dialog(page).getByRole("button", { name: "Show all" }).click();
    assert.equal(await cut(), false);
  });

  test("the test of one provider does not stay on the next", async (t) => {
    const { page } = await open(t, "providers/openai", { "POST admin/providers/anthropic/test": () => ({ results: [{ dialect: "anthropic", url: "u", ok: true, latency_ms: 12, output: "pong of anthropic" }] }) });
    const send = page.getByRole("button", { name: "Send a test request" });
    await send.waitFor();
    await page.evaluate(() => (location.hash = "#/providers/anthropic"));
    await page.getByText("https://api.anthropic.example/v1").waitFor();
    await send.click();
    await page.getByText("pong of anthropic").waitFor();
    // This one is read already: the page only moves on to it.
    await page.evaluate(() => (location.hash = "#/providers/openai"));
    await page.getByText("https://api.openai.example/v1").first().waitFor();
    assert.equal(await page.getByText("pong of anthropic").count(), 0);
  });

  test("a device authorization survives a lost answer, says when it ran out and opens only https", async (t) => {
    const provider = { id: "p-grok", name: "grok", preset: "grok-oauth", credentials: [] };
    let url = "https://accounts.x.ai/device";
    let expires = 60;
    let polls = 0;
    const { page } = await open(t, "providers/grok", {
      "GET admin/providers/grok": () => provider,
      "POST admin/providers/grok/oauth/start": () => ({ authorization_url: url, user_code: "XAI-1", expires_in: expires, interval: 2 }),
      "POST admin/providers/grok/oauth/complete": () => (++polls === 1 ? undefined : { id: "c", label: "key-1" }),
    });
    await page.context().route("https://accounts.x.ai/**", (r) => r.fulfill({ body: "" }));
    await page.getByRole("button", { name: /Link.*Grok/ }).click();
    const make = () => dialog(page).getByRole("button", { name: /link/i }).click();
    await make();
    await dialog(page).getByText(/XAI-1/).waitFor();
    await dialog(page).getByText("The Grok account is linked.").waitFor();
    assert.equal(polls, 2);

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Link.*Grok/ }).click();
    expires = 1;
    polls = -100;
    await make();
    await dialog(page).getByText(/XAI-1/).waitFor();
    await page.route("**/oauth/complete", (r) => r.fulfill({ status: 202, json: { status: "pending" } }));
    await dialog(page).getByText(/ran out before it was approved/).waitFor();

    url = "javascript:alert(1)";
    await make();
    await dialog(page).getByText(/not an https URL/).waitFor();
    assert.equal(await dialog(page).getByRole("link").count(), 0);
  });
});
