/*
 * What the console does when somebody else changes a thing while it is looked
 * at or edited, and when a part of a page cannot be read.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test, type TestContext } from "node:test";
import { type Browser, chromium, type Page, type Route } from "playwright";
import { build, preview, type PreviewServer } from "vite";

import { moduleOptions } from "../../../test/module.ts";

const app = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const shop = `${app}/prod`;
const desk = "01a2a202-8d5f-7be0-8d1c-5f0e9a7b3c21";

let browser: Browser;
let server: PreviewServer;
let base: string;
let dist: string;
before(async () => {
  dist = await mkdtemp(path.join(tmpdir(), "mast-meanwhile-"));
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

async function open(t: TestContext, address: string, prepare?: (page: Page) => Promise<unknown>) {
  const context = await browser.newContext({ locale: "en-US", reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.clock.install();
  await page.addInitScript(() => sessionStorage.setItem("mast.session", JSON.stringify({ access_token: "look", id_token: "a.b.c", expires_at: Date.now() + 8e7, issuer: location.origin, client_id: "look" })));
  // The mock keeps a saved draft for all tests alike, so none gets there.
  await page.route("**/envs/prod/draft", (r) => (r.request().method() === "GET" ? r.fallback() : r.fulfill({ json: {} })));
  await prepare?.(page);
  await page.goto(`${base}/#/${address}`);
  await page.locator("h1:not([role=status] *)").first().waitFor({ state: "attached" });
  await page.waitForLoadState("networkidle");
  return page;
}

type Json = Record<string, unknown>;
type Flags = Record<string, Json>;

// change alters what mast answers to a GET, from now on.
const change = (page: Page, url: string, edit: (json: Json) => Json) =>
  page.route(url, async (r: Route) => (r.request().method() === "GET" ? r.fulfill({ json: edit(await (await r.fetch()).json()) }) : r.fallback()));

const changeDoc = (page: Page, url: string, edit: (flags: Flags) => void, more: Json = {}) =>
  change(page, url, (json) => {
    const doc = JSON.parse(json.documentJson as string) as { flags: Flags };
    edit(doc.flags);
    return { ...json, documentJson: JSON.stringify(doc), ...more };
  });

const draft = "**/envs/prod/draft";
const live = "**/envs/prod/releases/0";

// poll lets the page read again what it reads every twenty seconds.
async function poll(page: Page, url: RegExp) {
  await Promise.all([page.waitForResponse((r) => r.request().method() === "GET" && url.test(r.url())), page.clock.fastForward(21_000)]);
  await page.waitForLoadState("networkidle");
}

const sent = async (page: Page, method: string, url: RegExp, act: () => Promise<unknown>) => (await Promise.all([page.waitForRequest((r) => r.method() === method && url.test(r.url())), act()]))[0].postDataJSON();

// writes counts what is sent to change something.
function writes(page: Page): string[] {
  const all: string[] = [];
  page.on("request", (r) => r.method() !== "GET" && all.push(`${r.method()} ${new URL(r.url()).pathname}`));
  return all;
}

describe("while somebody else changes the same", { concurrency: 3 }, () => {
  test("a webhook is saved with the revision its form was filled from", async (t) => {
    const page = await open(t, `${shop}/settings`);
    await page.getByRole("button", { name: "Edit webhook" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Every event taken in").click();
    await change(page, `**/v1/admin/apps/${app}`, (a) => ({ ...a, webhook: { ...(a.webhook as Json), enabled: false, revision: "32" } }));
    await poll(page, new RegExp(`/admin/apps/${app}$`));
    const body = await sent(page, "PUT", /\/webhook$/, () => dialog.getByRole("button", { name: "Save" }).click());
    assert.equal(body.revision, "31");
  });

  test("a dialog that kills a flag does not turn into one that restores it", async (t) => {
    const page = await open(t, `${shop}/flags/search.semantic`);
    await page.getByRole("button", { name: "Kill", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Kill search.semantic?" });
    await dialog.getByRole("textbox").fill("It burns");
    await changeDoc(page, live, (flags) => (flags["search.semantic"].killed = true));
    await poll(page, /\/releases\/0$/);
    await page.locator("button", { hasText: /^Restore$/ }).waitFor({ state: "attached" });
    assert.equal(await dialog.count(), 1);
    const body = await sent(page, "POST", /:kill$/, () => dialog.getByRole("button", { name: "Kill it now" }).click());
    assert.deepEqual(body, { killed: true, comment: "It burns" });
  });

  test("a dialog that lifts a limit does not turn into one that sets it", async (t) => {
    const page = await open(t, `${desk}/prod/settings`);
    await page.getByRole("button", { name: "Lift the limit" }).click();
    await change(page, `**/v1/admin/apps/${desk}`, (a) => ({ ...a, eventsOnly: false }));
    await poll(page, new RegExp(`/admin/apps/${desk}$`));
    const body = await sent(page, "POST", /:setEventsOnly$/, () => page.getByRole("alertdialog").getByRole("button", { name: "Lift the limit" }).click());
    assert.deepEqual(body, { eventsOnly: false });
  });

  test("a flag is not saved over a change that the page has not shown", async (t) => {
    const page = await open(t, `${shop}/flags/search.semantic`);
    const all = writes(page);
    await page.getByLabel("Description").fill("Mine");
    await changeDoc(page, draft, (flags) => (flags["search.semantic"].default = "on"), { revision: "8" });
    await page.getByRole("button", { name: "Save to draft" }).click();
    await page.getByText("Somebody else changed this flag in the draft since it was read here").waitFor();
    assert.deepEqual(all, []);
    // Once it was shown, whoever saves knows what is replaced.
    await page.getByRole("button", { name: "Reload" }).click();
    await page.getByText("Saving replaces their changes").waitFor();
    assert.equal(await page.getByLabel("Description").inputValue(), "Mine");
    const body = await sent(page, "PUT", /\/draft$/, () => page.getByRole("button", { name: "Save to draft" }).click());
    assert.equal(body.expectedRevision, "8");
    assert.equal(JSON.parse(body.documentJson).flags["search.semantic"].description, "Mine");
  });

  test("a change to another flag is kept, and stops nobody", async (t) => {
    const page = await open(t, `${shop}/flags/search.semantic`);
    await page.getByLabel("Description").fill("Mine");
    await changeDoc(page, draft, (flags) => (flags["payments.apple-pay"].description = "Theirs"), { revision: "8" });
    const body = await sent(page, "PUT", /\/draft$/, () => page.getByRole("button", { name: "Save to draft" }).click());
    const { flags } = JSON.parse(body.documentJson) as { flags: Flags };
    assert.deepEqual([flags["search.semantic"].description, flags["payments.apple-pay"].description], ["Mine", "Theirs"]);
  });

  test("parameters are saved together, over nothing that the page has not shown", async (t) => {
    const page = await open(t, `${shop}/parameters`);
    const all = writes(page);
    const items = page.getByRole("textbox", { name: /购物车最多放多少本书/ });
    const save = page.getByRole("button", { name: "Save to draft" });
    await items.fill("");
    await page.getByRole("switch", { name: "显示赠书入口" }).click();
    await page.getByRole("searchbox").fill("gifts");
    await items.waitFor({ state: "detached" });
    await save.click();
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-invalid") === "true");
    assert.deepEqual(all, [], "an empty number is not saved");
    await items.fill("120");
    // Somebody else changes one of the two, and a flag beside them.
    await changeDoc(page, draft, (flags) => {
      flags.shop_limit_cart_items.variants = { value: 300 };
      flags.shop_limit_list_name.variants = { value: 50 };
    }, { revision: "8" });
    await page.keyboard.press("Enter");
    await page.getByText("Somebody else just changed these in the draft: shop_limit_cart_items").waitFor();
    assert.deepEqual(all, []);
    await page.getByRole("button", { name: "Reload" }).click();
    await page.getByText("Somebody else changed this to 300").waitFor();
    assert.equal(await items.inputValue(), "120");
    const body = await sent(page, "PUT", /\/draft$/, () => save.click());
    assert.equal(body.expectedRevision, "8");
    const { flags } = JSON.parse(body.documentJson) as { flags: Flags };
    assert.deepEqual(flags.shop_limit_cart_items, { description: "购物车最多放多少本书（1–500）", type: "int", variants: { value: 120 }, default: "value", server_only: true });
    assert.deepEqual([flags.shop_client_gifts.default, flags.shop_limit_list_name.variants], ["on", { value: 50 }]);
    await save.waitFor({ state: "detached" });
    // One that is killed while it is edited can no longer be saved here.
    await page.getByRole("textbox", { name: "delivery-delay-days" }).fill("5");
    await changeDoc(page, live, (flags) => (flags["delivery-delay-days"].killed = true));
    await poll(page, /\/releases\/0$/);
    await page.getByText("can no longer be changed here").waitFor();
    await page.getByText("delivery-delay-days: 5").waitFor();
    assert.ok(await save.isDisabled());
  });

  test("undoing the changes of a flag takes what is live now", async (t) => {
    const page = await open(t, `${shop}/flags/search.semantic`);
    await page.getByRole("tab", { name: "Changes" }).click();
    await page.getByRole("button", { name: "Undo changes" }).click();
    await changeDoc(page, live, (flags) => (flags["search.semantic"].description = "Released since"));
    const body = await sent(page, "PUT", /\/draft$/, () => page.getByRole("alertdialog").getByRole("button", { name: "Undo changes" }).click());
    assert.equal(JSON.parse(body.documentJson).flags["search.semantic"].description, "Released since");
  });

  test("what is typed into the document stays, and is not saved over the change", async (t) => {
    const page = await open(t, `${shop}/draft`);
    await page.getByRole("tab", { name: "Document" }).click();
    const text = page.getByRole("textbox", { name: "Document" });
    const mine = '{"flags":{"mine":{"default":"on"}}}';
    await text.fill(mine);
    await changeDoc(page, draft, (flags) => (flags["payments.apple-pay"].description = "Theirs"), { revision: "8" });
    await poll(page, /\/draft$/);
    await page.getByText("This changed while you were editing").waitFor();
    assert.equal(await text.inputValue(), mine);
    const body = await sent(page, "PUT", /\/draft$/, () => page.getByRole("button", { name: "Save to draft" }).click());
    assert.equal(body.expectedRevision, "7", "mast refuses it");
  });

  test("an event format that is edited stays open when the list changes", async (t) => {
    const page = await open(t, `${shop}/schemas`);
    await page.getByRole("button", { name: "order.paid", exact: true }).click();
    const words = page.getByRole("dialog").getByLabel("Description");
    await words.fill("Mine");
    await change(page, "**/v1/apps/*/schemas", (r) => ({ schemas: (r.schemas as Json[]).map((s) => (s.name === "shelf.added" ? { ...s, description: "Theirs" } : s)) }));
    await page.clock.fastForward(11_000);
    await Promise.all([page.waitForResponse(/\/schemas$/), page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")))]);
    await page.getByText("Theirs").waitFor({ state: "attached" });
    assert.equal(await words.inputValue(), "Mine");
  });

  test("a rollback names the release it replaces, and leads to what it changed", async (t) => {
    const page = await open(t, `${shop}/releases/39`);
    await page.getByRole("button", { name: "Live, v41" }).click();
    await page.getByRole("button", { name: "Roll back to this" }).click();
    const dialog = page.getByRole("dialog", { name: "Roll prod back to v39" });
    // From here on v42 is the latest, with what v39 had.
    const old = await page.evaluate(async (url) => (await fetch(url, { headers: { Authorization: "Bearer look" } })).json(), `${base}/v1/apps/${shop.replace("/", "/envs/")}/releases/39`);
    const made = { ...old, version: "42" };
    await page.route("**/envs/prod/releases:rollback", (r) => r.fulfill({ json: made }));
    await page.route(/\/envs\/prod\/releases\/(0|42)$/, (r) => r.fulfill({ json: made }));
    const body = await sent(page, "POST", /:rollback$/, () => dialog.getByRole("button", { name: "Roll back to this" }).click());
    assert.deepEqual(body, { targetVersion: "39", comment: "", expectedBaseVersion: "41" });
    await page.waitForURL(/releases\/42$/);
    await page.getByText("v41 → v42").first().waitFor();
  });
});

describe("what a page says of what it has", { concurrency: 3 }, () => {
  test("a draft is tried as it would be published", async (t) => {
    const page = await open(t, `${shop}/evaluate?flag=search.semantic`, (p) => changeDoc(p, live, (flags) => (flags["search.semantic"].killed = true)));
    let version = "0";
    await page.route("**/envs/prod:evaluate", (r) => r.fulfill({ json: { key: "search.semantic", valueJson: "", variant: "", reason: "killed", rule: "", bucket: -1, releaseVersion: version } }));
    await page.getByRole("button", { name: "Draft", exact: true }).click();
    const run = page.getByRole("button", { name: "Evaluate", exact: true });
    const body = await sent(page, "POST", /:evaluate$/, () => run.click());
    assert.equal(body.useDraft, false);
    assert.equal(JSON.parse(body.documentJson).flags["search.semantic"].killed, true);
    await page.getByText("The flag is killed.").waitFor();
    // An older mast answers from what is live.
    version = "41";
    await run.click();
    await page.getByText("cannot try the two together").waitFor();
    assert.equal(await page.getByText("The flag is killed.").count(), 0);
  });

  test("a slip in the document's one field takes no flag out", async (t) => {
    const page = await open(t, `${shop}/draft`);
    const all = writes(page);
    await page.getByRole("tab", { name: "Document" }).click();
    await page.getByRole("textbox", { name: "Document" }).fill('{"flag":{}}');
    await page.getByRole("button", { name: "Save to draft" }).click();
    await page.getByText("A document is an object with").waitFor();
    assert.deepEqual(all, []);
  });

  test("a character that does not show is named in a difference", async (t) => {
    const page = await open(t, `${shop}/draft`, (p) => changeDoc(p, draft, (flags) => (flags["payments.apple-pay"].default = "off\u200b")));
    await page.locator("mark", { hasText: "U+200B" }).first().waitFor();
  });

  test("a release is not said to add every flag when the one before cannot be had", async (t) => {
    const page = await open(t, `${shop}/releases/40`, (p) => p.route("**/envs/prod/releases/39", (r) => r.fulfill({ status: 503, json: { title: "Service Unavailable", status: 503, detail: "down" } })));
    await page.clock.fastForward(5_000);
    await page.locator("[data-slot=record]").getByRole("alert").first().waitFor();
    assert.equal(await page.getByText("∅").count(), 0);
    assert.equal(await page.getByText("v39 → v40").count(), 0);
  });

  test("instances are not said to be up to date with a release that is not known", async (t) => {
    const page = await open(t, `${shop}/instances`, (p) => p.route(/\/envs\/prod\/releases/, (r) => r.fulfill({ status: 503, json: { title: "Service Unavailable", status: 503, detail: "down" } })));
    await page.clock.fastForward(5_000);
    await page.getByRole("main").getByRole("alert").first().waitFor();
    assert.equal(await page.getByText("Up to date").count(), 0);
    assert.equal(await page.getByText("checkout-7d9f8c6b5-x2kqp").count(), 0);
  });
});
