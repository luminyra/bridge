/*
 * Builds bridge and opens it on the made-up data of look/, under the policy it
 * is served with: its own pages and a service's, in both languages and schemes
 * and at three widths, through axe; how it stands when services do not answer
 * or refuse; and how the picked app, the links and the search go together with
 * the consoles embedded in it.
 *
 *   pnpm exec playwright install chromium && pnpm test:browser
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { type Browser, type BrowserContextOptions, chromium, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";

const axe = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const notes = "01a2a202-8d51-76f5-a2d8-edf9261bb394";
const studio = "01a2a202-8d5b-7f81-9894-74224bdb64fe";
const buyer = "01a2a202-8db2-72e1-b280-002527dc3780";
const pages = ["", "people", "people?q=zhouyanqiu", `people/${shop}/${buyer}`, `people/${shop}/nobody`, "till", "till/payments", "till/disputes", "till/payments/pay_01kd4x7m0001q8r2v5w9z3", "till/nowhere", "nowhere"];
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
  const configFile = path.join(import.meta.dirname, "../look/vite.config.ts");
  dist = await mkdtemp(path.join(tmpdir(), "bridge-look-"));
  const options = { configFile, logLevel: "error", build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false } } as const;
  await build(options);
  [browser, server] = await Promise.all([chromium.launch(), preview({ ...options, preview: { port: 0 } })]);
  base = `http://127.0.0.1:${(server.httpServer.address() as { port: number }).port}`;
});
after(async () => {
  await browser.close();
  await server.close();
  await rm(dist, { recursive: true });
});

// open is a new browser at a page of bridge, after the sign-in that it does by
// itself, with what went wrong.
async function open(address: string, look: BrowserContextOptions = {}, state = "", app = "") {
  const context = await browser.newContext({ locale: "en-US", reducedMotion: "reduce", ...look });
  if (state) await context.addCookies([{ name: "look", value: state, url: base }]);
  if (app) await context.addInitScript((a) => localStorage.getItem("bridge.app") ?? localStorage.setItem("bridge.app", a), app);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/status of [45]/.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(`${base}/#/${address}`);
  // What stands in for a page while it loads is a status.
  await page.locator(/slow/.test(state) ? "[data-slot=sidebar-wrapper] h1" : "h1:not([role=status] *)").first().waitFor({ state: "attached" });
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
    return violations.flatMap((v: { id: string; nodes: { target: string[]; failureSummary: string }[] }) => v.nodes.map((n) => `${v.id} ${n.target}: ${n.failureSummary.split("\n")[1]}`));
  });
}

async function sound({ page, problems }: { page: Page; problems: string[] }) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing runs off the side");
  assert.equal(await page.locator("h1").count(), 1, "one h1");
  assert.equal(await page.locator("main").count(), 1, "one main");
  assert.deepEqual(await audit(page), []);
  assert.deepEqual(problems, []);
}

const card = (page: Page, name: string) => page.locator("main section", { has: page.getByRole("heading", { name }) });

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
    for (const state of ["empty", "error", "slow", "denied", "till-error", "till-denied", "ward-denied"]) {
      test(`when the look is ${state}`, async () => {
        for (const address of ["", "till", `people/${shop}/${buyer}`]) {
          const opened = await open(address, look, state);
          if (state !== "slow") await opened.page.waitForLoadState("networkidle");
          await sound(opened);
          await opened.close();
        }
      });
    }
  });
}

describe("the services", { concurrency: 3 }, () => {
  test("one that refuses the operator is not there", async () => {
    const { page, close } = await open("", {}, "till-denied");
    await page.getByRole("heading", { name: "You have no access" }).waitFor();
    await close();
  });

  test("one that fails keeps its place, and says so on its card alone", async () => {
    const { page, close } = await open("", {}, "till-error");
    await card(page, "Payments").getByRole("alert").first().waitFor();
    await page.getByRole("navigation").getByRole("link", { name: /^Payments/ }).waitFor();
    await close();
  });

  test("one with an app of its own is signed in to when it is opened, and not before", async () => {
    const { page, problems, close } = await open("", {}, "apart");
    await card(page, "Payments").getByText("sign-in of its own").waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("bridge.till.session")), null);
    await page.getByRole("link", { name: "Open Payments" }).click();
    await page.getByRole("region", { name: "To do" }).waitFor();
    assert.match(page.url(), /#\/till/);
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("bridge.till.session")!).client_id), "look-till");
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("bridge.session")!).client_id), "look");
    assert.deepEqual(problems, []);
    await close();
  });

  test("a console is loaded when it is needed", async () => {
    const { page, close } = await open("people");
    const names = () => page.evaluate(() => performance.getEntriesByType("resource").map((r) => r.name));
    await page.waitForLoadState("networkidle");
    const before = (await names()).length;
    await page.getByRole("navigation").getByRole("link", { name: "Payments" }).click();
    await page.getByRole("region", { name: "To do" }).waitFor();
    assert.ok((await names()).length > before + 3);
    await close();
  });
});

describe("the picked app", { concurrency: 3 }, () => {
  const pick = async (page: Page, name: string) => {
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("menuitem", { name }).click();
  };

  test("the open page follows it, and it follows a link to another app's", async () => {
    const { page, problems, close } = await open("till/payments");
    await page.getByRole("table").waitFor();
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/till/payments?app=${notes}`);
    await page.waitForFunction(() => [...document.querySelectorAll("tbody tr")].every((r) => r.textContent?.includes("Fieldnotes")));
    await page.goto(`${base}/#/till/credit/${shop}/${buyer}`);
    await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
    // Another app has customers of its own.
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/till/credit?app=${notes}`);
    await pick(page, "Every app");
    await page.waitForURL((u) => u.hash === "#/till/credit");
    assert.deepEqual(problems, []);
    await close();
  });

  test("pages of no one app leave it alone, and links to the others carry it", async () => {
    const { page, close } = await open("till/ledger", {}, "", notes);
    await page.getByRole("heading", { name: "Ledger", level: 1 }).waitFor();
    assert.equal(new URL(page.url()).hash, "#/till/ledger");
    await page.getByRole("link", { name: "Disputes" }).click();
    await page.waitForURL((u) => u.hash === `#/till/disputes?app=${notes}`);
    await close();
  });

  test("one that a service does not serve says so", async () => {
    const { page, close } = await open("till/payments", {}, "", studio);
    await page.getByRole("heading", { name: "till does not serve this app" }).first().waitFor();
    await page.goto(`${base}/#/`);
    await card(page, "Payments").getByText("till does not serve this app").waitFor();
    await close();
  });

  test("one that is gone is forgotten", async () => {
    const { page, close } = await open("", {}, "", "01a2a202-0000-7000-8000-000000000000");
    await page.getByRole("button", { name: "App: Every app. Pick another" }).waitFor();
    await close();
  });

  test("the services name the apps where ward refuses", async () => {
    const { page, close } = await open("", {}, "ward-denied");
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("menuitem", { name: "山隅书店" }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Find a user" }).count(), 0);
    await close();
  });
});

describe("going around", { concurrency: 3 }, () => {
  test("Back leads through bridge and a console as through one", async () => {
    const { page, problems, close } = await open("");
    await page.getByRole("link", { name: "See disputes" }).click();
    await page.getByRole("heading", { name: "Disputes", level: 1 }).waitFor();
    await page.getByRole("navigation").getByRole("link", { name: "Subscriptions" }).click();
    await page.getByRole("heading", { name: "Subscriptions", level: 1 }).waitFor();
    await page.goBack();
    await page.getByRole("heading", { name: "Disputes", level: 1 }).waitFor();
    await page.goBack();
    await page.getByText("What happens in every app").waitFor();
    await page.goForward();
    await page.getByRole("heading", { name: "Disputes", level: 1 }).waitFor();
    assert.equal(await page.title(), "Disputes · till");
    assert.deepEqual(problems, []);
    await close();
  });

  test("a person is found and leads into the console, and to themselves in an app with the same users", async () => {
    const { page, problems, close } = await open("people");
    await page.getByRole("textbox").fill("yanqiu.zhou@example.com");
    await page.getByRole("link", { name: /周砚秋/ }).click();
    const payments = page.getByRole("region", { name: "Payments" }).last();
    await payments.getByText("The Winter Catalogue, hardcover").waitFor();
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("menuitem", { name: "Fieldnotes" }).click();
    await page.waitForURL((u) => u.hash === `#/people/${notes}/${buyer}`);
    await page.getByRole("link", { name: "Statement" }).click();
    await page.waitForURL((u) => u.hash === `#/till/credit/${notes}/${buyer}`);
    assert.deepEqual(problems, []);
    await close();
  });

  test("the search finds what the open console has, the services and the apps", async () => {
    const { page, close } = await open("till/ledger");
    await page.getByRole("heading", { name: "Ledger", level: 1 }).waitFor();
    await page.keyboard.press("ControlOrMeta+k");
    const box = page.getByRole("dialog").getByRole("combobox");
    await box.fill("reconc");
    await page.getByRole("option", { name: /Reconciliation/ }).waitFor();
    assert.deepEqual(await audit(page), []);
    await box.fill("Fieldnotes");
    await page.getByRole("option", { name: /^Fieldnotes/ }).click();
    await page.getByRole("button", { name: "App: Fieldnotes. Pick another" }).waitFor();
    await page.keyboard.press("ControlOrMeta+k");
    assert.equal(await page.getByRole("dialog").count(), 1);
    await box.fill("Overview");
    await page.getByRole("option", { name: /^Overview/ }).last().click();
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    await page.keyboard.press("ControlOrMeta+k");
    await box.fill("zhouyanqiu");
    await page.getByRole("option", { name: /Find the user/ }).click();
    await page.getByRole("link", { name: /周砚秋/ }).waitFor();
    await close();
  });

  test("a language and a scheme picked are those of the console too", async () => {
    const { page, close } = await open("till/payments");
    await page.getByRole("heading", { name: "Payments", level: 1 }).waitFor();
    await page.getByRole("button", { name: "Switch to 中文" }).click();
    await page.getByRole("heading", { name: "支付", level: 1 }).waitFor();
    await page.getByRole("navigation").getByRole("link", { name: "争议" }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    await close();
  });

  test("on a phone the rail and the pages are in the sheet, which a pick closes", async () => {
    const { page, close } = await open("", looks[2]);
    await page.locator("[data-slot=sidebar-trigger]").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("link", { name: "支付" }).click();
    await sheet.waitFor({ state: "hidden" });
    await page.locator("[data-slot=sidebar-trigger]").click();
    await sheet.getByRole("link", { name: "争议" }).click();
    await sheet.waitFor({ state: "hidden" });
    await page.getByRole("heading", { name: "争议", level: 1 }).waitFor();
    await close();
  });

  test("a token that a service refuses is renewed, and ends the session when ward gives none", async () => {
    const { page, close } = await open("till/ledger");
    await page.getByRole("heading", { name: "Ledger", level: 1 }).waitFor();
    await page.route("**/oauth2/authorize*", (route) => route.abort());
    await page.route("**/api/till/v1/payments*", (route) => route.fulfill({ status: 401, json: { code: "TILL_UNAUTHENTICATED", message: "expired" } }));
    // The made-up ward gives no refresh token, so there is nothing to renew.
    await page.getByRole("navigation").getByRole("link", { name: "Payments" }).last().click();
    await page.waitForFunction(() => !sessionStorage.getItem("bridge.session"));
    await close();
  });

  test("signing out ends every session", async () => {
    const { page, close } = await open("till", {}, "apart");
    await page.getByRole("region", { name: "To do" }).waitFor();
    // The made-up ward lets everyone in again at once.
    await page.route("**/oauth2/authorize*", (route) => route.abort());
    await page.getByRole("button", { name: /林夏/ }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForFunction(() => !sessionStorage.getItem("bridge.session") && !sessionStorage.getItem("bridge.till.session"));
    await close();
  });
});
