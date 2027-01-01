/*
 * Builds the console and opens it on the made-up data of look/, under the
 * policy it is served with: every page in both languages and schemes, at three
 * widths, through axe; its other states; amounts as they are written; and a
 * walk by the keyboard.
 *
 *   pnpm exec playwright install chromium && pnpm test:modules
 */
import assert from "node:assert/strict";
import { moduleOptions } from "../../../test/module.ts";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { type Browser, type BrowserContextOptions, chromium, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";

const axe = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const payment = "pay_01kd4x7m0001q8r2v5w9z3";
const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const twice = "pay_01kd4x7m0777q8r2v5w9z3";
const pages = ["", `payments/${twice}`, "payments", "payments?currency=UGX", `payments/${payment}`, "subscriptions", "subscriptions/sub_01kd4x7m0001", "credit", "credit/01a2a202-8d43-7a49-bd6d-8588e016ad4d/customer-1054", "disputes", "reconciliation", `reconciliation/${day(1)}`, `reconciliation/${day(2)}`, "reconciliation/2026-01-01", "ledger", "ledger/stripe:USD", "audit", "settings", "settings?app=01a2a202-8d43-7a49-bd6d-8588e016ad4d", "settings?app=01a2a202-8d51-76f5-a2d8-edf9261bb394", "providers", "providers/stripe", "providers/wechatpay", "providers/appstore", "nowhere"];
const looks = [
  { locale: "en-US", colorScheme: "light", viewport: { width: 1440, height: 900 } },
  { locale: "zh-CN", colorScheme: "light", viewport: { width: 1024, height: 768 } },
  { locale: "zh-CN", colorScheme: "dark", viewport: { width: 390, height: 844 } },
  { locale: "en-US", colorScheme: "dark", viewport: { width: 1440, height: 900 } },
] satisfies BrowserContextOptions[];

let browser: Browser;
let server: PreviewServer;
let base: string;
let dist: string;
before(async () => {
  dist = await mkdtemp(path.join(tmpdir(), "till-look-"));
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

// open is a new browser at a page of the console, signed in, with what went wrong.
async function open(address: string, look: BrowserContextOptions = {}, state = "") {
  const context = await browser.newContext({ locale: "en-US", reducedMotion: "reduce", ...look });
  if (state) await context.addCookies([{ name: "look", value: state, url: base }]);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && !/status of [45]/.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.addInitScript(() => sessionStorage.setItem("till.session", JSON.stringify({ access_token: "look", id_token: "a.b.c", expires_at: Date.now() + 8e7, issuer: location.origin, client_id: "look" })));
  await page.goto(`${base}/#/${address}`);
  // The heading of the page itself: what stands in for it while it loads is a status.
  await page.locator(state === "slow" ? "[data-slot=sidebar-wrapper] h1" : "h1:not([role=status] *)").first().waitFor({ state: "attached" });
  return { page, problems, close: () => context.close() };
}

async function audit(page: Page): Promise<string[]> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
  // Through the debugger, as the page's policy lets no other script in.
  await page.evaluate(axe);
  return page.evaluate(async () => {
    // @ts-expect-error axe is a global of the script above.
    const { violations } = await axe.run(document, {
      runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
      rules: { "target-size": { enabled: false }, region: { enabled: !document.querySelector("[role=menu],[role=listbox],[data-sonner-toast]") } },
    });
    // Scrolled out of sight in a dialog, a link to a page, whose address begins
    // with a hash, is taken for a skip link.
    const route = (v: { id: string }, n: { html: string }) => v.id === "skip-link" && /href="[^"]*#\//.test(n.html);
    return violations.flatMap((v: { id: string; nodes: { target: string[]; html: string; failureSummary: string }[] }) => v.nodes.filter((n) => !route(v, n)).map((n) => `${v.id} ${n.target}: ${n.failureSummary.split("\n")[1]}`));
  });
}

async function sound({ page, problems }: { page: Page; problems: string[] }) {
  // An address of a record opens it over its list.
  if (/#\/(payments|subscriptions|credit|reconciliation|ledger|providers)\/[^/?]/.test(page.url())) await page.locator("[data-slot=record]").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing runs off the side");
  assert.equal(await page.locator("h1").count(), 1, "one h1");
  assert.deepEqual(await audit(page), []);
  assert.deepEqual(problems, []);
}

for (const look of looks) {
  describe(`${look.locale} ${look.colorScheme} ${look.viewport.width}`, { concurrency: 3 }, () => {
    for (const address of pages) {
      test(`/${address}`, async () => {
        const opened = await open(address, look);
        await opened.page.waitForLoadState("networkidle");
        await sound(opened);
        await opened.close();
      });
    }
    for (const state of ["empty", "error", "slow", "denied"]) {
      test(`when the API is ${state}`, async () => {
        for (const address of state === "denied" ? [""] : ["", "payments", `payments/${payment}`, "ledger", "settings", "providers"]) {
          const opened = await open(address, look, state);
          if (state !== "slow") await opened.page.waitForLoadState("networkidle");
          await sound(opened);
          await opened.close();
        }
      });
    }
  });
}

test("payment filters keep the currency and provider marks after selection", async () => {
  const { page, close } = await open("payments");
  const currency = page.getByRole("combobox", { name: "Currency" });
  await currency.click();
  const yen = page.getByRole("option", { name: "JPY", exact: true });
  await yen.locator('[data-symbol="¥"]').waitFor();
  await yen.click();
  await currency.locator('[data-symbol="¥"]').waitFor();
  await page.waitForURL(/currency=JPY/);
  const provider = page.getByRole("combobox", { name: "Provider" });
  await provider.click();
  await page.getByRole("option", { name: "Alipay", exact: true }).click();
  await provider.locator("svg.lucide-wallet").waitFor();
  await close();
});

test("credit grants show currency suggestions and accept custom units", async () => {
  const { page, close } = await open("credit");
  await page.getByRole("button", { name: "Grant credit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("svg.lucide-banknote").waitFor();
  const unit = dialog.getByRole("combobox", { name: "Currency" });
  await unit.click();
  await page.getByRole("option", { name: "JPY", exact: true }).click();
  assert.equal(await unit.inputValue(), "JPY");
  await unit.fill("XYZ");
  assert.equal(await unit.inputValue(), "XYZ");
  await close();
});

describe("what the overview says", { concurrency: 3 }, () => {
  test("which providers take no real money, on every page", async () => {
    const { page, close } = await open("payments", { locale: "zh-CN" });
    await page.getByRole("complementary", { name: "模拟收款" }).getByText("支付宝、Stripe和微信支付是沙箱或模拟渠道，不会有资金往来。").waitFor();
    await close();
  });

  test("nothing of them when till is older than the console", async () => {
    const { page, problems, close } = await open("payments", {}, "old");
    await page.getByRole("table").getByText("48.90 USD", { exact: true }).waitFor();
    assert.equal(await page.getByRole("complementary", { name: "Simulated payments" }).count(), 0);
    assert.deepEqual(problems, []);
    await close();
  });

  test("its figures are till's, and pending refunds lead nowhere", async () => {
    const { page, close } = await open("");
    const todo = page.getByRole("region", { name: "To do" });
    assert.deepEqual(await todo.locator("li p.font-medium").allInnerTexts(), ["1 dispute due soon", "WeChat Pay refuses till's key", "1 deleted customer may still be charged", "Refund 19.99 USD to customer-1054", "1 more payment to refund", "1 open dispute", "2 reconciliation problems", "1 past-due subscription", "3 pending refunds"]);
    assert.equal(await todo.locator("li", { hasText: "pending refunds" }).locator("a, button").count(), 0);
    assert.deepEqual(await todo.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href"))), ["/#/disputes?state=open", "/#/providers/wechatpay", "/#/subscriptions?q=customer-1031&app=01a2a202-8d43-7a49-bd6d-8588e016ad4d", `/#/payments/${twice}`, "/#/disputes?state=open", `/#/reconciliation/${day(1)}`, "/#/subscriptions?status=past_due"]);
    await close();
  });

  test("a payment charged twice leads to its refund, for who may refund", async () => {
    for (const [state, may] of [["", true], ["viewer", false]] as const) {
      const { page, problems, close } = await open("", {}, state);
      await page.getByRole("link", { name: `See the payment ${twice}` }).click();
      await page.getByText("The customer was charged twice.").waitFor();
      assert.equal(await page.getByRole("button", { name: "Refund" }).count(), may ? 1 : 0);
      assert.deepEqual(problems, []);
      await close();
    }
  });

  test("amounts have the decimals of their currency", async () => {
    const { page, close } = await open("payments");
    const table = page.getByRole("table");
    // Stripe takes UGX with two decimals and yen and won with none.
    for (const amount of ["48.90 USD", "128,000 JPY", "45,000 KRW", "75,000.00 UGX"]) await table.getByText(amount, { exact: true }).waitFor();
    await page.goto(`${base}/#/`);
    const totals = page.getByRole("region", { name: "By currency and provider" });
    await totals.getByRole("table").waitFor();
    for (const row of await totals.locator("tbody tr").allInnerTexts()) assert.match(row, /JPY|KRW/.test(row) ? /\s[\d,]+ (JPY|KRW)/ : /\s[\d,]+\.\d\d (USD|UGX|CNY)/, row);
    assert.doesNotMatch((await totals.locator("tbody tr", { hasText: /JPY|KRW/ }).allInnerTexts()).join(), /\d\.\d/);
    await close();
  });

  test("someone who may only read is offered no change", async () => {
    const { page, close } = await open(`payments/${payment}`, {}, "viewer");
    await page.getByRole("region", { name: "Timeline" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Refund" }).count(), 0);
    await close();
  });
});

describe("the settings of an app", { concurrency: 2 }, () => {
  const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
  const notes = "01a2a202-8d51-76f5-a2d8-edf9261bb394";

  test("stand in the order that every console has", async () => {
    const { page, close } = await open(`settings?app=${shop}`);
    await page.getByRole("region", { name: "Delete app" }).waitFor();
    const names = await page.locator("main section").evaluateAll((all) => all.map((e) => e.getAttribute("aria-label")));
    const at = ["Status", "Webhook", "Keys for backends", "ward key", "Delete app"].map((n) => names.findIndex((x) => x?.toLowerCase() === n.toLowerCase()));
    assert.ok(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1])), `${names}`);
    await close();
  });

  test("are found at the addresses they had before", async () => {
    const { page, close } = await open(`apps/${shop}`);
    await page.waitForURL((u) => u.hash === `#/settings?app=${shop}`);
    await page.goto(`${base}/#/apps`);
    await page.waitForURL((u) => u.hash === "#/settings");
    await page.getByRole("table").getByRole("link", { name: "Fieldnotes" }).click();
    await page.waitForURL((u) => u.hash === `#/settings?app=${notes}`);
    await close();
  });

  test("open for an app that was just set up", async () => {
    const { page, close } = await open("settings");
    const fresh = "01a2a202-0000-7000-8000-00000000aaaa";
    await page.route("**/v1/apps", (r) => (r.request().method() === "POST" ? r.fulfill({ json: {} }) : r.continue()));
    await page.getByRole("button", { name: "Set up app" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("App ID").fill(fresh);
    const [sent] = await Promise.all([page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/v1/apps")), dialog.getByRole("button", { name: "Set up app" }).click()]);
    assert.deepEqual(sent.postDataJSON(), { id: fresh });
    await page.waitForURL((u) => u.hash === `#/settings?app=${fresh}`);
    await page.getByRole("region", { name: "Status" }).waitFor();
    await close();
  });

  test("ask before another app is picked with something unsaved", async () => {
    const { page, close } = await open(`settings?app=${shop}`);
    const bundle = page.getByLabel("Bundle ID");
    await bundle.fill("com.example.other");
    await page.getByRole("button", { name: "App", exact: true }).click();
    await page.getByRole("combobox", { name: "Search by app name or ID" }).fill("ieldnote");
    await page.getByRole("option", { name: /Fieldnotes/ }).click();
    const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
    await ask.getByRole("button", { name: "Cancel" }).click();
    assert.equal(await bundle.inputValue(), "com.example.other");
    assert.match(page.url(), new RegExp(`app=${shop}$`));
    await close();
  });
});

test("apps have the names and icons of ward, and their IDs without ward", async () => {
  const { page, problems, close } = await open("disputes");
  const cell = page.locator("td", { has: page.locator("span.relative.grid") }).first();
  await page.locator("td [data-icon=shown]").first().waitFor();
  assert.equal(await cell.innerText(), "山隅书店");
  assert.deepEqual(problems, []);
  await page.route("**/oauth2/apps?**", (r) => r.abort());
  await page.reload();
  await cell.getByText("01a2a202-8d43").waitFor();
  assert.equal(await cell.locator("[data-icon]").count(), 0);
  assert.equal(await page.locator("[data-sonner-toast]").count(), 0);
  await close();
});

describe("by the keyboard", { concurrency: 3 }, () => {
  test("every control of the overview is reached in turn, and shows that it has the focus", async () => {
    const { page, close } = await open("");
    await page.getByRole("link", { name: "See disputes" }).first().waitFor();
    const reached: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const at = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        if (!e || e === document.body) return null;
        const s = getComputedStyle(e);
        const seen = (s.outlineStyle !== "none" && s.outlineWidth !== "0px") || s.boxShadow.replace(/rgba\(0, 0, 0, 0\)[^,]*,?/g, "").trim() !== "" || !!e.closest("[class*=focus-within],[class*=has-]");
        return { name: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim() || e.tagName, seen };
      });
      if (!at) break;
      assert.ok(at.seen, `${at.name} shows the focus`);
      reached.push(at.name);
    }
    for (const name of ["Overview", "Payments", "See disputes", "See the day", "See subscriptions", "Every day"]) assert.ok(reached.includes(name), `${name} is reached, of ${reached}`);
    await close();
  });

  test("a refund is asked about twice, and the focus goes back", async () => {
    const { page, close } = await open(`payments/${payment}`);
    const refund = page.getByRole("button", { name: "Refund" });
    await refund.focus();
    await page.keyboard.press("Enter");
    const dialog = page.locator("[role=dialog][data-nested]");
    await dialog.getByLabel("Reason").fill("A test");
    assert.deepEqual(await audit(page), []);
    await dialog.getByRole("button", { name: "Continue" }).press("Enter");
    await dialog.getByRole("button", { name: "Refund 36.90 USD" }).waitFor();
    assert.deepEqual(await audit(page), []);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.textContent?.includes("Refund"));
    await close();
  });

  test("a payment opens over the list, and closing it leaves the list as it was", async () => {
    const { page, problems, close } = await open("payments?provider=stripe");
    const link = page.locator("tbody a[href*='payments/']").nth(7);
    // The router notes where the list is as it hears of the scrolling, which is
    // in the next frame: a click by a script would come before that.
    await link.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await link.click();
    const record = page.locator("[data-slot=record]");
    await record.getByRole("region", { name: "Timeline" }).waitFor();
    assert.match(page.url(), /payments\/pay_\w+\?provider=stripe$/);
    const at = await page.evaluate(() => scrollY);
    await page.keyboard.press("Escape");
    await record.waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("href")?.includes("payments/pay_"));
    assert.match(page.url(), /payments\?provider=stripe$/);
    assert.equal(await page.evaluate(() => scrollY), at);
    await page.goForward();
    await record.waitFor();
    assert.deepEqual(problems, []);
    await close();
  });

  test("a payment opened by its address closes to the list", async () => {
    const { page, close } = await open(`payments/${payment}`);
    await page.locator("[data-slot=record]").getByRole("region", { name: "Timeline" }).waitFor();
    await page.getByRole("button", { name: "Close" }).click();
    await page.waitForURL(/payments$/);
    await page.getByRole("table").waitFor();
    await close();
  });

  test("something typed in a record is not lost without a question", async () => {
    const { page, problems, close } = await open("providers");
    await page.locator("main a[href$='providers/stripe']").first().click();
    const record = page.locator("[data-slot=record]");
    const secret = record.getByPlaceholder("sk_live_…");
    await secret.fill("sk_test_typed");
    const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
    for (const leave of [() => page.keyboard.press("Escape"), () => page.mouse.click(5, 450), () => page.goBack()]) {
      await leave();
      await ask.waitFor();
      await ask.getByRole("button", { name: "Cancel" }).click();
      await ask.waitFor({ state: "detached" });
      assert.equal(await secret.inputValue(), "sk_test_typed");
      assert.match(page.url(), /providers\/stripe$/);
    }
    await page.keyboard.press("Escape");
    await ask.getByRole("button", { name: "Leave" }).click();
    await record.waitFor({ state: "detached" });
    assert.match(page.url(), /providers$/);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a filter and the search open, pick and close", async () => {
    const { page, close } = await open("payments");
    const status = page.getByRole("combobox", { name: "Status" });
    await status.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("option", { name: "Processing" }).waitFor();
    assert.deepEqual(await audit(page), []);
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("dialog").getByRole("combobox").fill("Ledger");
    await page.getByRole("option", { name: /Ledger/ }).first().waitFor();
    await page.keyboard.press("Enter");
    await page.waitForURL(/ledger$/);
    await close();
  });
});

describe("a change whose end is not what was asked", { concurrency: 3 }, () => {
  test("a refund that the provider refuses is said to have failed, and why", async () => {
    const { page, close } = await open(`payments/${payment}`);
    await page.route("**/v1/payments/*/refunds", (r) => r.fulfill({ json: { id: "ref_2", status: "failed", failure_reason: "The balance is too low" } }));
    await page.getByRole("button", { name: "Refund" }).click();
    const dialog = page.locator("[role=dialog][data-nested]");
    await dialog.getByLabel("Reason").fill("A test");
    await dialog.getByRole("button", { name: "Continue" }).click();
    await dialog.getByRole("button", { name: "Refund 36.90 USD" }).click();
    await dialog.getByText("The provider refused this refund. No money went back.").filter({ visible: true }).waitFor();
    await dialog.getByText("The balance is too low").last().waitFor({ state: "attached" });
    assert.equal(await page.getByText("Refund sent to the provider").count(), 0);
    await close();
  });

  test("a signing secret is not replaced twice when the first answer is lost", async () => {
    const { page, close } = await open(`settings?app=${shop}`);
    const asked: string[] = [];
    await page.route("**/v1/apps/*/webhook-secret*", (r) => {
      asked.push(new URL(r.request().url()).search);
      return asked.length === 1 ? r.abort() : r.fulfill({ status: 409, json: { code: "TILL_SETTINGS_CHANGED", message: "changed" } });
    });
    await page.getByRole("button", { name: "Replace secret" }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByText("Another change stops it at once.").waitFor();
    await dialog.getByRole("button", { name: "Replace secret" }).click();
    await dialog.getByText("the new secret may be in use already").waitFor();
    await dialog.getByRole("button", { name: "Replace secret" }).click();
    await dialog.getByText("Nothing was replaced this time.").waitFor();
    assert.deepEqual(asked, ["?revision=7", "?revision=7"]);
    await close();
  });

  test("a key whose answer is lost is looked for in the list, which is read again", async () => {
    const { page, close } = await open(`settings?app=${shop}`);
    await page.route("**/v1/apps/*/keys", (r) => r.abort());
    await page.getByRole("button", { name: "New key" }).click();
    const dialog = page.getByRole("dialog").last();
    await dialog.getByLabel("Name").fill("worker-2");
    const again = page.waitForRequest((r) => r.method() === "GET" && r.url().endsWith(`/v1/apps/${shop}`));
    await dialog.getByRole("button", { name: "New key" }).click();
    await dialog.getByText("the key may have been made").waitFor();
    await again;
    await close();
  });
});

test("the payments behind the overview's flow are of its days in UTC", async () => {
  const { page, close } = await open("", { timezoneId: "Asia/Shanghai" });
  await page.getByRole("button", { name: /^Stripe.*; Provider;/ }).click();
  const asked = page.waitForRequest((r) => new URL(r.url()).pathname === "/v1/payments" && r.url().includes("to="));
  await page.getByRole("dialog").getByRole("button", { name: /^See/ }).or(page.getByRole("dialog").getByRole("link", { name: /^See/ })).click();
  const sent = new URL((await asked).url()).searchParams;
  assert.match(sent.get("from")!, /T00:00:00\.000Z$/);
  assert.match(sent.get("to")!, /T00:00:00\.000Z$/);
  await page.getByText("Days in UTC").waitFor();
  await close();
});

test("the figures of an app do not stand under another while it loads", async () => {
  const { page, close } = await open("");
  const todo = page.getByRole("region", { name: "To do" });
  await todo.getByText("1 dispute due soon").waitFor();
  await page.route((url) => url.pathname === "/v1/overview" && url.searchParams.has("app"), () => {});
  await page.getByRole("combobox", { name: "App", exact: true }).click();
  await page.getByRole("option", { name: "Fieldnotes" }).click();
  await page.waitForURL(/app=/);
  await todo.getByText("1 dispute due soon").waitFor({ state: "detached", timeout: 5000 });
  await close();
});

test("the next deadline is of every open dispute, not of the newest page", async () => {
  const context = await open("");
  const { page, close } = context;
  const due = (n: number) => new Date(Date.now() + n * 86_400_000 + 3_600_000).toISOString();
  const dispute = (id: string, days: number) => ({ id, app: shop, payment_id: payment, amount: 100, currency: "USD", reason: "fraudulent", status: "needs_response", open: true, due_time: due(days), create_time: due(-1) });
  await page.route("**/v1/disputes?**", (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.get("page_token") ? { disputes: [dispute("dp_old", 2)] } : { disputes: [dispute("dp_new", 9)], next_page_token: "2" } }));
  await page.goto(`${base}/#/disputes`);
  const figures = page.locator("[class*='@container/figures']");
  await figures.getByText("2 days left").waitFor();
  await close();
});

test("unpaid subscriptions are told apart from the past due, each with its list", async () => {
  const { page, close } = await open("payments");
  await page.route("**/v1/overview?**", async (r) => {
    const o = await (await r.fetch()).json();
    await r.fulfill({ json: { ...o, attention: { ...o.attention, past_due: 3, unpaid: 2 } } });
  });
  await page.goto(`${base}/#/`);
  const todo = page.getByRole("region", { name: "To do" });
  for (const [text, status] of [["1 past-due subscription", "past_due"], ["2 unpaid subscriptions", "unpaid"]]) assert.equal(await todo.locator("li", { hasText: text }).getByRole("link").getAttribute("href"), `/#/subscriptions?status=${status}`);
  await close();
});

test("a provider is simulated without an account", async () => {
  const opened = await open("providers/alipay", { locale: "zh-CN" });
  const { page } = opened;
  await page.getByLabel("应用标识").waitFor();
  await page.getByRole("switch", { name: "模拟收款" }).click();
  await page.getByLabel("应用标识").waitFor({ state: "detached" });
  await sound(opened);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/simulated.png` });
  const sent = page.waitForRequest((r) => r.method() === "PUT");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("alertdialog").getByText("不会真的收款").waitFor();
  await page.getByRole("button", { name: "核对并保存" }).click();
  assert.equal((await sent).postDataJSON().settings.simulated, "true");
  await opened.close();
});

test("a plan that is paid period by period has its price here", async () => {
  const opened = await open(`settings?app=${shop}`, { locale: "zh-CN" });
  const { page } = opened;
  await page.getByRole("button", { name: "添加套餐" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("套餐标识").fill("member");
  await dialog.getByText("支付宝、微信按期付款").click();
  await dialog.getByLabel("每期价格（人民币）").fill("30");
  await dialog.getByLabel("每期长度").fill("3");
  await sound(opened);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/plan.png` });
  const sent = page.waitForRequest((r) => r.method() === "PUT");
  await dialog.getByRole("button", { name: "继续" }).click();
  await page.getByRole("button", { name: "添加套餐" }).last().click();
  const { amount, currency, interval, interval_count, stripe_price } = (await sent).postDataJSON();
  assert.deepEqual([amount, currency, interval, interval_count, stripe_price], [3000, "CNY", "month", 3, ""]);
  await opened.close();
});
