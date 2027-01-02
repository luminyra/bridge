/*
 * Builds deck and opens it on the made-up data of look/, under the policy it
 * is served with: its own pages and a service's, in both languages and schemes
 * and at three widths, through axe; how it stands when services do not answer
 * or refuse; and how the picked app, the links and the search go together with
 * the consoles embedded in it.
 *
 *   pnpm exec playwright install chromium && pnpm test:browser
 */
import { fixtureBrandArt } from "./brand-art.ts";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { type Browser, type BrowserContextOptions, chromium, type Page } from "playwright";
import { build, preview, type InlineConfig, type PreviewServer } from "vite";


const axe = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const notes = "01a2a202-8d51-76f5-a2d8-edf9261bb394";
const studio = "01a2a202-8d5b-7f81-9894-74224bdb64fe";
const buyer = "01a2a202-8db2-72e1-b280-002527dc3780";
// Of crate: a file of the person above. Of coffer: a call that waits, and the
// organizations of its managers.
const photo = `${buyer}/US55LK2KEJNJ5RX4BIRQNG5BLL`;
const call = "01a2a202-8db2-72e1-b280-002527dff671";
const [bookstore, harbor] = ["01a2a202-0000-7000-8000-000000000001", "01a2a202-0000-7000-8000-000000000002"];
const operations = ["atoll", "isle", "crew", "tide", "tug", "pier"];
const names = ["ward", "bell", "till", "mast", "beacon", "crate", "murmur", "lark", "parley", "quay", "weir", "coffer", "fleet", "berth", ...operations];
const pages = [
  "",
  "services",
  "parley",
  "apps",
  `apps/${shop}`,
  "apps/nobody",
  "people",
  "people?q=zhouyanqiu",
  `people/${shop}/${buyer}`,
  `people/${shop}/nobody`,
  "nowhere",
  ...["", "/apps", `/apps/${shop}/users`, `/apps/${shop}/users/${buyer}`, `/apps/${shop}/machines`, `/apps/${shop}/sign-in`, `/apps/${shop}/settings`, "/me"].map((p) => `ward${p}`),
  ...["", "/todos", "/audit", `/apps/${shop}/notifications`, `/apps/${shop}/templates/order.shipped`, `/apps/${shop}/channels/email`, `/apps/${shop}/preferences?user=${buyer}`].map((p) => `bell${p}`),
  ...["", "/payments", "/disputes", "/payments/pay_01kd4x7m0001q8r2v5w9z3", "/nowhere"].map((p) => `till${p}`),
  ...["", "/flags", "/flags/search.semantic", "/draft", "/instances", "/apps", "/settings"].map((p) => `mast/${shop}/prod${p}`),
  ...["", "/sources", "/links", "/funnel"].map((p) => `beacon${p}`),
  ...["", "/files", `/files?app=${shop}`, `/files/${shop}/${photo}`, "/purposes", `/purposes/${shop}/review-photo`, `/settings?app=${shop}`, "/audit"].map((p) => `crate${p}`),
  ...[`/apps/${shop}`, `/apps/${shop}/reports`, `/apps/${shop}/posts`, `/apps/${shop}/users/${buyer}`, `/apps/${shop}/settings`, `/apps/${shop}/settings/words`, "/audit"].map((p) => `murmur${p}`),
  ...["", `/apps/${shop}/reports`, `/apps/${shop}/groups`, `/apps/${shop}/users/${buyer}`, `/apps/${shop}/settings`, `/apps/${shop}/settings/words`, `/apps/${shop}/settings/push`, "/audit"].map((p) => `lark${p}`),
  ...["", "/routes", "/routes/weir-models", "/draft", "/revisions/6", "/gateways", "/audit"].map((p) => `quay${p}`),
  ...["", "/usage?by=member", "/providers/anthropic", "/routes/sonnet", "/members", "/keys", "/applications/app-reader", "/mcp", "/audit", "/me"].map((p) => `weir${p}`),
  ...["", `/approvals/${call}`, "/credentials", "/grants", "/invocations", "/audit"].map((p) => `coffer${p}`),
  "fleet", "fleet/agents", "fleet/agents?agent=review", "fleet/nodes", "fleet/nodes?node=worker-west",
  ...["", "/installs", "/approvals", "/sources", "/reviews", "/policies", "/audit", "/submissions", "/submissions?plugin=c-meetingminutes&version=1.1.0", "/publishers", "/listed", "/reports", "/market", "/official"].map((p) => `berth${p}`),
  ...operations,
];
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
  dist = await mkdtemp(path.join(tmpdir(), "deck-look-"));
  const options = { configFile, plugins: [fixtureBrandArt()], logLevel: "error", build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false } } satisfies InlineConfig;
  await build(options);
  browser = await chromium.launch();
  server = await preview({ ...options, preview: { port: 0 } });
  base = `http://127.0.0.1:${(server.httpServer.address() as { port: number }).port}`;
});
after(async () => {
  await browser?.close();
  await server?.close();
  await rm(dist, { recursive: true });
});

// open is a new browser at a page of deck, after the sign-in that it does by
// itself, with what went wrong.
async function open(address: string, look: BrowserContextOptions = {}, state = "", app = "") {
  const context = await browser.newContext({ locale: "en-US", reducedMotion: "reduce", ...look });
  if (state) await context.addCookies([{ name: "look", value: state, url: base }]);
  if (app) await context.addInitScript((a) => localStorage.getItem("deck.app") ?? localStorage.setItem("deck.app", a), app);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/status of [45]/.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(`${base}/#/${address}`);
  // coffer has a sign-in of its own, which leads through ward.
  if (address.startsWith("coffer") && state !== "denied") await page.waitForFunction(() => sessionStorage.getItem("deck.coffer.session") && !location.search);
  // What stands in for a page while it loads is a status. A console says who is
  // signed in even when it is slow, so that its page comes, with a title that
  // is seen.
  const title = !/slow/.test(state) ? "h1:not([role=status] *)" : /^(|people.*)$/.test(address) ? "[data-slot=sidebar-wrapper] h1" : "[data-slot=sidebar-wrapper] h1:not(.sr-only)";
  await page.locator(title).first().waitFor({ state: "attached" });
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
      // Without a skip link, axe takes a page below the fold of the sidebar,
      // whose address is in the hash, for one.
      rules: { "target-size": { enabled: false }, "skip-link": { enabled: false }, region: { enabled: !document.querySelector("[role=menu],[role=listbox],[data-sonner-toast]") } },
    });
    return violations.flatMap((v: { id: string; nodes: { target: string[]; failureSummary: string }[] }) => v.nodes.map((n) => `${v.id} ${n.target}: ${n.failureSummary.split("\n")[1]}`));
  });
}

async function sound({ page, problems }: { page: Page; problems: string[] }) {
  // An address of a record opens it over its list, but for whom every
  // service refuses: they are told so, in place of deck.
  const refused = await page.getByRole("heading", { name: /^(You have no access|没有访问权限)$/ }).count();
  if (!refused && /#\/(people\/[^/]+|till\/(payments|subscriptions|reconciliation|ledger|providers)|quay\/(routes|clusters|providers|revisions)|weir\/(providers|routes|models|applications)|coffer\/(approvals|credentials|invocations))\/[^/?]/.test(page.url())) await page.locator("[data-slot=record]").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing runs off the side");
  assert.equal(await page.locator("h1").count(), 1, "one h1");
  assert.equal(await page.locator("main").count(), 1, "one main");
  assert.equal(await page.locator("select:visible, input[list]:visible").count(), 0, "choices use the shared menu");
  assert.deepEqual(await audit(page), []);
  assert.deepEqual(problems, []);
}

// picked waits until an app is the one picked, also while a record that is open
// covers the switcher; shut closes the record, which gives the switcher back.
const picked = (page: Page, app: string) => page.getByRole("button", { name: `App: ${app}. Pick another`, includeHidden: true }).waitFor();
const shut = async (page: Page) => {
  await page.locator("[data-slot=record]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("[data-slot=record]").waitFor({ state: "detached" });
};

const showAllServices = (page: Page) => page.locator("main").getByRole("button", { name: /^(All services|全部服务)/ }).click();
const card = (page: Page, name: string) => page.locator("main section", { has: page.getByRole("heading", { name }) });

// CI splits each scheme in two. Alternate the starting shard across looks
// so that both shards cover the same mix of pages and slow service states.
const shard = process.env.DECK_PAGE_SHARD;
assert.ok(!shard || shard === "1" || shard === "2", "DECK_PAGE_SHARD must be 1 or 2");
for (const [lookIndex, look] of looks.entries()) {
  const inShard = (_: unknown, index: number) => !shard || (lookIndex + index) % 2 === Number(shard) - 1;
  describe(`${look.locale} ${look.colorScheme} ${look.viewport.width}`, { concurrency: 3 }, () => {
    for (const address of pages.filter(inShard)) {
      test(`/${address}`, async () => {
        const opened = await open(address, look, "", address === "parley" || address.startsWith("beacon/") ? shop : "");
        // Till's service loading screen also has an h1. Audit the payment
        // overview once its lazy route has replaced that temporary heading.
        if (address === "till") await opened.page.getByRole("main").getByRole("heading", { level: 1, name: /^(Overview|概览)$/ }).waitFor();
        await opened.page.waitForLoadState("networkidle");
        await sound(opened);
        await opened.close();
      });
    }
    const person = `people/${shop}/${buyer}`;
    // All at once, on every service's first page; and each service alone, on a
    // wide and on a narrow page.
    const states: [string, string[]][] = [
      ...["empty", "error", "slow", "denied"].map((state): [string, string[]] => [state, ["", ...names, person]]),
      ...(look === looks[0] || look === looks[2] ? names : []).flatMap((name) => ["error", "denied"].map((state): [string, string[]] => [`${name}-${state}`, ["", name, person]])),
      ["bell-viewer", ["bell"]],
      ["weir-viewer", ["", "weir"]],
    ];
    for (const [state, addresses] of states.filter(inShard)) {
      test(`when the look is ${state}`, async () => {
        for (const address of addresses) {
          const opened = await open(address, look, state);
          if (state !== "slow") await opened.page.waitForLoadState("networkidle");
          await sound(opened).catch((e: Error) => assert.fail(`/${address}: ${e.message}`));
          await opened.close();
        }
      });
    }
  });
}

async function pickAppService(page: Page, service: RegExp) {
  await page.getByRole("navigation").getByRole("region", { name: "App services" }).getByRole("link", { name: service }).click();
}

async function chooseOption(page: Page, field: ReturnType<Page["getByRole"]>, option: string) {
  await field.click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

describe("the services", { concurrency: 3 }, () => {
  test("the rail groups visible services and the command menu finds IAM", async (t) => {
    const { page, close } = await open("apps", {}, "quay-denied");
    t.after(close);
    const rail = page.getByRole("navigation");
    await rail.getByRole("region", { name: "Security" }).getByRole("link", { name: /Identity & access.*ward/ }).waitFor();
    await page.waitForLoadState("networkidle");
    const gateways = rail.getByRole("region", { name: "Gateways & connections" });
    await gateways.getByRole("link", { name: /Connection gateway.*pier/ }).waitFor();
    assert.equal(await gateways.locator('a[href$="#/quay"]').count(), 0);
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("dialog").getByRole("combobox").fill("IAM");
    await page.getByRole("option", { name: /Identity & access/ }).click();
    await page.waitForURL((u) => u.hash.startsWith("#/ward"));
  });

  test("one that refuses the operator is not there", async () => {
    const { page, close } = await open("", {}, "till-denied");
    await showAllServices(page);
    await card(page, "Identity & access").getByText("Sign-up").waitFor();
    await page.waitForLoadState("networkidle");
    assert.equal(await page.getByRole("link", { name: /Payments/ }).count(), 0);
    await close();
  });

  test("an operator whom all of them refuse is told so", async () => {
    const { page, close } = await open("", {}, "denied");
    await page.getByRole("heading", { name: "You have no access" }).waitFor();
    await close();
  });

  test("one that fails keeps its place, and says so on its card alone", async () => {
    const { page, close } = await open("", {}, "till-error");
    await card(page, "Payments").getByRole("alert").first().waitFor();
    await page.getByRole("navigation").getByRole("link", { name: /^Payments.*till/ }).waitFor();
    await close();
  });

  test("one that refuses every token says so alone, and signs the operator out of nothing", async () => {
    const { page, close } = await open("");
    // The made-up ward gives no refresh token, but answers whoever has one.
    await page.evaluate(() => sessionStorage.setItem("deck.session", JSON.stringify({ ...JSON.parse(sessionStorage.getItem("deck.session")!), refresh_token: "look" })));
    // Keep the refusals so we can check their bodies without timing the network.
    await page.addInitScript(() => {
      const refused: Response[] = [];
      Object.assign(window, { refused });
      const send = window.fetch;
      window.fetch = async (...args) => {
        const res = await send(...args);
        if (res.status === 401 && res.url.includes("/api/bell/")) refused.push(res);
        return res;
      };
    });
    await page.route("**/api/bell/**", (route) => route.fulfill({ status: 401, json: { status: 401 } }));
    const renewal = page.waitForRequest((r) => /oauth2\/token/.test(r.url()) && !!r.postData()?.includes("refresh_token="));
    let left = false;
    page.on("request", (r) => (left ||= /oauth2\/authorize/.test(r.url())));
    await page.reload();
    await renewal;
    await card(page, "Notices").getByRole("alert").filter({ hasText: "does not accept this sign-in" }).waitFor();
    await page.getByRole("link", { name: "See disputes" }).first().waitFor();
    // The original and the retried responses are released. Not by waiting for
    // an idle network: Chromium may never report the end of a script that the
    // reload cut off.
    await page.waitForFunction(() => {
      const { refused } = window as typeof window & { refused: Response[] };
      return refused.length >= 2 && refused.every((res) => res.bodyUsed);
    });
    assert.equal(left, false, "nobody is sent to sign in again");
    assert.ok(await page.evaluate(() => sessionStorage.getItem("deck.session")));
    await close();
  });

  for (const [what, address, status] of [
    ["does not answer", "**/api/ward/**", 500],
    ["does not list the apps", /\/api\/ward\/v1\/apps$/, 500],
    ["does not find users", /\/api\/ward\/v1\/apps\/[^/]+\/users/, 500],
  ] as const) {
    test(`a user is not said to be nobody when ward ${what}`, async () => {
      const { page, close } = await open("people");
      await page.route(address, (route) => route.fulfill({ status, json: { status } }));
      await page.goto(`${base}/#/people?q=zhouyanqiu`);
      await page.reload();
      await page.locator("main").getByRole("alert").filter({ hasText: `answered with an error (${status})` }).waitFor();
      assert.equal(await page.getByText("No user is called").count(), 0);
      await close();
    });
  }

  test("a user is not said to be nobody where ward refuses the operator", async () => {
    const { page, close } = await open("people?q=zhouyanqiu", {}, "ward-denied");
    await page.getByText("Users cannot be looked up here").waitFor();
    assert.equal(await page.getByText("No user is called").count(), 0);
    await close();
  });

  test("one with an app of its own is signed in to when it is opened, and not before", async () => {
    const { page, problems, close } = await open("", {}, "apart");
    await showAllServices(page);
    await card(page, "Payments").getByText("sign-in of its own").waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("deck.till.session")), null);
    await page.getByRole("link", { name: "Open Payments" }).click();
    await page.getByRole("region", { name: "To do" }).waitFor();
    assert.match(page.url(), /#\/till/);
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("deck.till.session")!).client_id), "look-till");
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("deck.session")!).client_id), "look");
    assert.deepEqual(problems, []);
    await close();
  });

  test("a console is loaded when it is needed", async () => {
    const { page, close } = await open("people");
    const names = () => page.evaluate(() => performance.getEntriesByType("resource").map((r) => r.name));
    await page.waitForLoadState("networkidle");
    const before = (await names()).length;
    await pickAppService(page, /^Payments.*till/);
    await page.getByRole("region", { name: "To do" }).waitFor();
    assert.ok((await names()).length > before + 3);
    await close();
  });
});

describe("the apps", { concurrency: 2 }, () => {
  const made = "01a2a202-0000-7000-8000-00000000aaaa";

  // changing answers every change that deck makes, and keeps what was sent.
  async function changing(page: Page, refuse: (path: string) => boolean = () => false) {
    const sent: [string, unknown][] = [];
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      if (request.method() === "GET") return route.continue();
      const path = new URL(request.url()).pathname.replace("/api/", "");
      sent.push([`${request.method()} ${path}`, request.postDataJSON()]);
      if (refuse(path)) return route.fulfill({ status: 503, json: { detail: "not now" } });
      if (path === "ward/v1/apps") return route.fulfill({ json: { appId: made, name: "Fresh", createTime: new Date().toISOString(), poolId: "p", iconUrl: "" } });
      return route.fulfill({ json: path.endsWith("/secretKeys") ? { secret: "rk_look" } : {} });
    });
    return sent;
  }

  test("say in which services each is set up, and lead to its settings there", async () => {
    const { page, problems, close } = await open("apps");
    const row = page.getByRole("row").filter({ hasText: "Fieldnotes" });
    await row.getByText("Payments: Turned off").waitFor();
    await page.getByRole("link", { name: /山隅书店/ }).click();
    await page.getByRole("main").getByRole("link", { name: "App settings in Payments" }).click();
    await page.waitForURL((u) => u.hash === `#/till/settings?app=${shop}`);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a new one is made at ward and set up in the services picked, and trying again does the rest alone", async () => {
    const { page, problems, close } = await open("apps");
    let refusing = true;
    const sent = await changing(page, (path) => refusing && path === "mast/v1/admin/apps");
    await page.getByRole("button", { name: "Create app" }).click();
    const form = page.getByRole("dialog", { name: "Create app" });
    await form.getByLabel("Name").fill("Fresh");
    for (const name of [/^Payments/, /^Flags/]) await form.getByRole("checkbox", { name }).click();
    assert.deepEqual(await audit(page), []);
    await form.getByRole("button", { name: "Create" }).click();
    await page.getByText("Some of it failed.").waitFor();
    await page.getByText("not now").waitFor();
    assert.deepEqual(await audit(page), []);
    assert.deepEqual(sent, [
      ["POST ward/v1/apps", { name: "Fresh", shareUsersWith: "", closeSignUp: true }],
      [`POST ward/v1/apps/${made}:setSignUp`, { identifiers: [] }],
      [`POST ward/v1/apps/${made}/secretKeys`, { readOnly: true }],
      ["POST till/v1/admin/apps", { appId: made }],
      [`POST till/v1/admin/apps/${made}:setWardKey`, { key: "rk_look" }],
      ["POST mast/v1/admin/apps", { appId: made }],
    ]);
    sent.length = 0;
    refusing = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByText("Everything is set up.").waitFor();
    assert.deepEqual(sent.map(([what]) => what), ["POST mast/v1/admin/apps", `POST mast/v1/admin/apps/${made}:setWardKey`]);
    assert.ok(!(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes("rk_look"), "the key is kept nowhere");
    assert.deepEqual(problems, []);
    await close();
  });

  test("one that has some of the services is set up in others", async () => {
    const { page, close } = await open("apps");
    const sent = await changing(page);
    await page.getByRole("main").getByRole("button", { name: "Internal apps", exact: true }).click();
    await page.getByRole("link", { name: /内部实验台/ }).click();
    await page.getByRole("button", { name: "Set up services" }).click();
    const form = page.getByRole("dialog", { name: "Set up services" });
    assert.equal(await form.getByRole("checkbox", { name: /^Chat/ }).count(), 0, "it has that one");
    await form.getByRole("button", { name: "Set up", exact: true }).click();
    await form.getByText("Pick at least one.").waitFor();
    await form.getByRole("checkbox", { name: /^Notices/ }).click();
    await form.getByRole("button", { name: "Set up", exact: true }).click();
    await page.getByText("Everything is set up.").waitFor();
    assert.deepEqual(sent.map(([what]) => what.replace(/[0-9a-f-]{36}/, "ID")), ["POST ward/v1/apps/ID/secretKeys", "POST bell/v1/admin/apps", "POST bell/v1/admin/apps/ID:setWardKey"]);
    await close();
  });

  test("are not said to be none when ward does not list them", async () => {
    const { page, close } = await open("people");
    await page.route(/\/api\/ward\/v1\/apps$/, (route) => route.fulfill({ status: 500, json: { status: 500 } }));
    await page.goto(`${base}/#/apps`);
    await page.reload();
    await page.locator("main").getByRole("alert").filter({ hasText: "answered with an error (500)" }).first().waitFor();
    assert.equal(await page.getByText("There is no app yet.").count(), 0);
    await close();
  });

  test("nobody is offered a change that they may not make", async () => {
    const { page, close } = await open(`apps/${shop}`, {}, "viewer");
    await page.getByRole("link", { name: "App settings in Notices" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Configure credential" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Set up services" }).count(), 0);
    await close();
  });
});

describe("the picked app", { concurrency: 3 }, () => {
  const pick = async (page: Page, name: string) => {
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name }).click();
  };

  test("the open page follows it, and it follows a link to another app's", async () => {
    const { page, problems, close } = await open("till/payments");
    await page.getByRole("table").waitFor();
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/till/payments?app=${notes}`);
    await page.waitForFunction(() => [...document.querySelectorAll("tbody tr")].every((r) => r.textContent?.includes("Fieldnotes")));
    await page.goto(`${base}/#/till/credit/${shop}/${buyer}`);
    await picked(page, "山隅书店");
    await shut(page);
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

  test("ward's and bell's pages of an app go along, and stand aside when every app is picked", async () => {
    const { page, problems, close } = await open(`ward/apps/${shop}/users/${buyer}`);
    await picked(page, "山隅书店");
    await shut(page);
    // Items are an app's own: its list is where the other's are.
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/ward/apps/${notes}/users`);
    await page.getByRole("link", { name: "周砚秋" }).waitFor();
    await pick(page, "Every app");
    await page.waitForURL((u) => u.hash === "#/ward/apps");
    assert.equal(await page.getByRole("navigation").getByRole("link", { name: "Machines" }).count(), 0);
    await page.goto(`${base}/#/bell/apps/${shop}/templates/order.shipped`);
    await picked(page, "山隅书店");
    await shut(page);
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/bell/apps/${notes}/templates`);
    await page.getByRole("navigation").getByRole("link", { name: "Audit log" }).click();
    await page.waitForURL((u) => u.hash === `#/bell/audit?app=${notes}`);
    await page.goto(`${base}/#/bell/apps/${notes}/channels`);
    await page.getByRole("heading", { name: "Channels", level: 1 }).waitFor();
    await pick(page, "Every app");
    await page.waitForURL((u) => u.hash === "#/bell/");
    assert.deepEqual(problems, []);
    await close();
  });

  test("one that is made in ward's console is picked, and offered to a bell that does not serve it", async () => {
    const { page, problems, close } = await open("ward/apps");
    const made = "01a2a202-8d99-7000-8000-000000000001";
    let there = false;
    await page.route("**/api/ward/v1/apps", async (route) => {
      if (route.request().method() === "POST") {
        there = true;
        return route.fulfill({ json: { appId: made, name: "Lantern" } });
      }
      const res = await route.fetch();
      const { apps } = (await res.json()) as { apps: object[] };
      await route.fulfill({ json: { apps: there ? [...apps, { ...apps[0], appId: made, poolId: made, name: "Lantern", iconUrl: "" }] : apps } });
    });
    await page.getByRole("button", { name: "Create app" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Lantern");
    await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
    await page.getByRole("button", { name: "App: Lantern. Pick another" }).waitFor();
    await page.getByRole("heading", { name: "Sign-in", level: 1 }).waitFor();
    assert.equal(new URL(page.url()).hash, `#/ward/apps/${made}/sign-in`);
    await pickAppService(page, /^Notices.*bell/);
    await page.getByRole("heading", { name: "bell does not serve this app" }).first().waitFor();
    await page.getByRole("button", { name: "Set up app" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "App ID", exact: true }).getByText("Lantern", { exact: true }).waitFor();
    assert.deepEqual(await audit(page), []);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a console of one app at a time asks for one, and picks it here", async () => {
    const { page, problems, close } = await open("murmur");
    await page.getByRole("main").getByRole("link", { name: "山隅书店" }).click();
    await page.waitForURL((u) => u.hash === `#/murmur/apps/${shop}`);
    await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
    await page.getByRole("navigation").getByRole("link", { name: "Posts" }).last().click();
    await page.getByRole("heading", { name: "Posts", level: 1 }).waitFor();
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/murmur/apps/${notes}/posts`);
    await page.getByRole("table").getByText("Three kingfishers").waitFor();
    assert.deepEqual(problems, []);
    await close();
  });

  test("one that a service does not serve says so", async () => {
    const { page, close } = await open("till/payments", {}, "", studio);
    await page.getByRole("heading", { name: "till does not serve this app" }).first().waitFor();
    await page.goto(`${base}/#/`);
    await showAllServices(page);
    await card(page, "Payments").getByText("till does not serve this app").waitFor();
    await close();
  });

  // Each page with a form that stays open, and what is typed there.
  const forms: [string, (page: Page) => Promise<unknown>][] = [
    [`murmur/apps/${shop}/settings`, (page) => page.getByLabel("Where their files must be").fill("mine/")],
    [`lark/apps/${shop}/settings`, (page) => page.getByLabel("Members of a group at most").fill("77")],
  ];
  for (const [address, type] of forms) {
    test(`/${address} is not left with something unsaved before it asked`, async () => {
      const { page, problems, close } = await open(address);
      const ask = page.getByRole("alertdialog");
      const stays = async () => {
        await ask.waitFor();
        await ask.getByRole("button", { name: "Cancel" }).click();
        await ask.waitFor({ state: "detached" });
        await page.waitForTimeout(150);
        assert.equal(new URL(page.url()).hash, `#/${address}`);
        await page.getByRole("button", { name: /^Save/ }).first().waitFor();
        assert.equal(await page.evaluate(() => (window as { kept?: boolean }).kept), true, "not loaded anew");
      };
      await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
      await page.evaluate(() => void ((window as { kept?: boolean }).kept = true));
      await type(page);
      await pick(page, "Fieldnotes");
      await stays();
      await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
      await pickAppService(page, /^Payments.*till/);
      await stays();
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("dialog").getByRole("combobox").fill("till");
      await page.getByRole("option", { name: /Payments/ }).first().click();
      await stays();
      // Going on asks once.
      await pick(page, "Fieldnotes");
      await ask.getByRole("button", { name: "Switch" }).click();
      await page.getByRole("button", { name: "App: Fieldnotes. Pick another" }).waitFor();
      await page.waitForURL((u) => u.hash !== `#/${address}`);
      await ask.waitFor({ state: "detached" });
      await page.locator("h1").first().waitFor();
      assert.deepEqual(problems, []);
      await close();
    });
  }

  test("a record is not closed with something unsaved before it asked", async () => {
    const { page, problems, close } = await open(`crate/purposes/${shop}/review-photo`);
    const ask = page.getByRole("alertdialog");
    const box = page.getByRole("checkbox", { name: "Machine accounts" });
    const was = await box.isChecked();
    await box.click();
    const leave = [
      () => page.keyboard.press("Escape"),
      () => page.mouse.click(5, 450),
      async () => {
        await page.keyboard.press("ControlOrMeta+k");
        await page.locator("[role=combobox]:focus").fill("till");
        await page.getByRole("option", { name: /Payments/ }).first().click();
      },
    ];
    for (const by of leave) {
      await by();
      await ask.waitFor();
      await ask.getByRole("button", { name: "Cancel" }).click();
      await ask.waitFor({ state: "detached" });
      assert.equal(new URL(page.url()).hash, `#/crate/purposes/${shop}/review-photo`);
      assert.equal(await box.isChecked(), !was);
    }
    await page.keyboard.press("Escape");
    await ask.getByRole("button", { name: "Leave" }).click();
    await page.locator("[data-slot=record]").waitFor({ state: "detached" });
    assert.match(page.url(), /crate\/purposes(\?|$)/);
    assert.deepEqual(problems, []);
    await close();
  });

  test("Back asks too, and an app is changed without a question where nothing was typed", async () => {
    const { page, problems, close } = await open(`lark/apps/${shop}/groups`);
    await page.getByRole("navigation").getByRole("link", { name: "App settings" }).last().click();
    await page.getByLabel("Members of a group at most").fill("77");
    await page.goBack();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await page.waitForURL((u) => u.hash === `#/lark/apps/${shop}/settings`);
    assert.equal(await page.getByLabel("Members of a group at most").inputValue(), "77");
    await page.getByRole("button", { name: "Discard" }).click();
    await pick(page, "Fieldnotes");
    await page.waitForURL((u) => u.hash === `#/lark/apps/${notes}/settings`);
    assert.equal(await page.getByRole("alertdialog").count(), 0);
    assert.deepEqual(problems, []);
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
    await page.getByRole("option", { name: "山隅书店" }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Find a user" }).count(), 0);
    await close();
  });
});

describe("mast", { concurrency: 3 }, () => {
  test("its pages are of the picked app, and the environment stays its own", async () => {
    const { page, problems, close } = await open("mast");
    // Each page is of one app: at every app it picks one.
    await page.waitForURL((u) => u.hash === `#/mast/${shop}/prod`);
    await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
    await page.getByRole("group", { name: "Environment" }).getByRole("button", { name: "staging" }).click();
    await page.getByRole("link", { name: "Instances", exact: true }).click();
    await page.waitForURL((u) => u.hash === `#/mast/${shop}/staging/instances`);
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name: "Fieldnotes" }).click();
    await page.waitForURL((u) => u.hash === `#/mast/${notes}/staging/instances`);
    await page.getByRole("heading", { name: "Instances", level: 1 }).waitFor();
    await page.goto(`${base}/#/mast/${shop}/prod/flags/search.semantic`);
    await picked(page, "山隅书店");
    await page.getByRole("heading", { name: "search.semantic", level: 2 }).waitFor();
    assert.deepEqual(problems, []);
    await close();
  });

  test("an app that it does not serve is said to be so, until another is picked", async () => {
    const { page, problems, close } = await open("mast", {}, "", studio);
    await page.getByRole("heading", { name: "mast does not serve this app" }).first().waitFor();
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name: "Fieldnotes" }).click();
    await page.waitForURL((u) => u.hash === `#/mast/${notes}/prod`);
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name: "拾光影像工作室" }).click();
    await page.getByRole("heading", { name: "mast does not serve this app" }).first().waitFor();
    assert.deepEqual(problems, []);
    await close();
  });

  test("one that ward does not know has its pages all the same", async () => {
    const { page, problems, close } = await open("mast/01a2a202-8d5f-7be0-8d1c-5f0e9a7b3c21/prod/flags");
    await page.getByRole("heading", { name: "Flags", level: 1 }).waitFor();
    await page.getByRole("button", { name: "App: 01a2a202-8d5f-7be0-8d1c-5f0e9a7b3c21. Pick another" }).waitFor();
    // Ward is asked for its apps anew once, and not for ever.
    let asked = 0;
    page.on("request", (r) => r.url().endsWith("/api/ward/v1/apps") && asked++);
    await page.waitForTimeout(500);
    assert.ok(asked < 2, `${asked} requests`);
    assert.deepEqual(problems, []);
    await close();
  });

  test("its card lists the apps, and what waits in production of the picked one", async () => {
    const { page, close } = await open("");
    const asked: string[] = [];
    page.on("request", (r) => /\/api\/mast\/v1\/apps\//.test(r.url()) && asked.push(r.url()));
    await page.reload();
    await showAllServices(page);
    await card(page, "Flags").getByRole("link", { name: "Open the flags of Fieldnotes" }).waitFor();
    await page.waitForLoadState("networkidle");
    assert.deepEqual(asked, [], "no app is asked after");
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name: "山隅书店" }).click();
    await card(page, "Flags").getByText("The draft has 5 unpublished changes").waitFor();
    await card(page, "Flags").getByRole("link", { name: "Open the flag", exact: true }).click();
    await page.waitForURL((u) => u.hash === `#/mast/${shop}/prod/flags/gift-cards`);
    await close();
  });
});

describe("crate", { concurrency: 3 }, () => {
  test("its card says what is stored and what needs a look", async () => {
    const { page, problems, close } = await open("");
    await showAllServices(page);
    await card(page, "Files").getByText("Space used").waitFor();
    await card(page, "Files").getByRole("link", { name: "See the files" }).click();
    await page.waitForURL((u) => u.hash === `#/crate/files?app=${shop}&purpose=home-banner`);
    await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
    assert.deepEqual(problems, []);
    await close();
  });

  test("a list of files asks for an app first, and a file leads to its app", async () => {
    const { page, close } = await open("crate/files");
    await page.getByText("Whose files do you want to see?").waitFor();
    await page.locator("main").getByRole("link", { name: "Fieldnotes" }).click();
    await page.getByRole("button", { name: "App: Fieldnotes. Pick another" }).waitFor();
    await page.goto(`${base}/#/crate/files/${shop}/${photo}`);
    await picked(page, "山隅书店");
    await page.getByRole("button", { name: "Open and record" }).click();
    await page.getByRole("img", { name: /Content of the file/ }).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("[data-slot=record] img")].every((i) => i.complete && i.naturalWidth > 0));
    await close();
  });

  test("a person's files lead into the console", async () => {
    const { page, problems, close } = await open(`people/${shop}/${buyer}`);
    const latest = page.getByRole("region", { name: "Latest files" });
    await latest.getByRole("link", { name: /书架一角/ }).waitFor();
    await page.getByRole("region", { name: "What this uploader uses" }).getByRole("meter").first().waitFor();
    await latest.getByRole("link", { name: "All files" }).click();
    await page.waitForURL((u) => u.hash === `#/crate/files?app=${shop}&uploader=${buyer}`);
    assert.deepEqual(problems, []);
    await close();
  });
});

describe("lark", { concurrency: 3 }, () => {
  test("its card names the reports that wait: for all apps where, for one those that wait longest", async () => {
    const { page, problems, close } = await open("");
    await showAllServices(page);
    await card(page, "Chat").getByText("6 open reports").waitFor();
    await close();
    const one = await open("", {}, "", shop);
    await showAllServices(one.page);
    const lark = card(one.page, "Chat");
    assert.match(await lark.getByRole("listitem").first().innerText(), /reported 5 days ago/);
    await lark.getByRole("link", { name: /^Look at the report/ }).first().click();
    await one.page.waitForURL((u) => u.hash.startsWith(`#/lark/apps/${shop}/reports/`));
    await one.page.getByRole("button", { name: "Open and record" }).waitFor();
    assert.deepEqual([...problems, ...one.problems], []);
    await one.close();
  });

  test("its pages are of the picked app, and an address picks one", async () => {
    const { page, close } = await open("lark/audit", {}, "", notes);
    await page.waitForURL((u) => u.hash.includes(`app=${notes}`));
    await page.goto(`${base}/#/lark/apps/${shop}/groups`);
    await page.getByRole("button", { name: "App: 山隅书店. Pick another" }).waitFor();
    await page.getByRole("link", { name: "深夜闲聊" }).click();
    await page.getByRole("heading", { name: "深夜闲聊" }).waitFor();
    await close();
    const other = await open("lark", {}, "", studio);
    await other.page.getByRole("heading", { name: "lark does not serve this app" }).first().waitFor();
    await other.close();
  });

  test("the pictures of a reported message show once it was opened", async () => {
    const { page, problems, close } = await open(`lark/apps/${shop}/reports?kind=spam`);
    await page.locator("tr", { hasText: "4 messages" }).getByRole("link", { name: /Spam/ }).click();
    await page.getByRole("button", { name: "Open and record" }).click();
    await page.getByRole("img", { name: /Reported image/ }).waitFor();
    await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    assert.deepEqual(problems, []);
    await close();
  });

  test("a person's reports and groups lead into the console, and direct conversations are only counted", async () => {
    const { page, problems, close } = await open(`people/${shop}/${buyer}`);
    const chat = page.getByRole("region", { name: "In chat" });
    await chat.getByText("Direct conversations").waitFor();
    assert.equal(await chat.getByRole("link").count(), 1);
    await page.getByRole("region", { name: "Reports by them" }).getByRole("link", { name: "See all" }).click();
    await page.waitForURL((u) => u.hash.includes(`/lark/apps/${shop}/reports?state=all&reporter=${buyer}`));
    assert.deepEqual(problems, []);
    await close();
  });
});

describe("quay", { concurrency: 3 }, () => {
  test("its pages are of the platform, and leave the picked app alone", async () => {
    const { page, problems, close } = await open("", {}, "", notes);
    await showAllServices(page);
    await card(page, "API gateway").getByText("1 gateway is behind").waitFor();
    await card(page, "API gateway").getByRole("link", { name: "All gateways" }).click();
    await page.getByRole("heading", { name: "Gateways", level: 1 }).waitFor();
    assert.equal(await page.getByRole("button", { name: /Pick another/ }).count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), notes);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a control plane key kept by its own console does not count", async () => {
    const { page, close } = await open("people");
    await page.evaluate(() => localStorage.setItem("quay.credential", JSON.stringify({ kind: "key", token: "qcp_kept" })));
    const sent: (string | undefined)[] = [];
    page.on("request", (r) => r.url().includes("/api/quay/") && sent.push(r.headers().authorization));
    await page.goto(`${base}/#/quay/audit?kind=route`);
    await page.reload();
    await page.getByRole("table").getByText("weir-legacy").waitFor();
    assert.deepEqual([...new Set(sent)], ["Bearer look"]);
    await close();
  });
});

describe("weir", { concurrency: 3 }, () => {
  test("its card has the last days and what needs doing, and leads to it", async () => {
    const { page, problems, close } = await open("");
    await showAllServices(page);
    const models = card(page, "Models");
    await models.getByText("Last 7 days").waitFor();
    await models.getByRole("link", { name: "See route" }).click();
    await page.getByRole("heading", { name: "cellar-llama", level: 2 }).waitFor();
    assert.match(page.url(), /#\/weir\/routes\/cellar-llama/);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a member sees their own account, and nothing of the gateway is asked for", async () => {
    const { page, problems, close } = await open("", {}, "weir-viewer");
    const asked: string[] = [];
    page.on("request", (r) => r.url().includes("/weir/v1/admin/") && asked.push(r.url()));
    await showAllServices(page);
    await card(page, "Models").getByText("Your own requests, last 7 days").waitFor();
    await page.goto(`${base}/#/weir`);
    await page.getByRole("heading", { name: "Your usage" }).waitFor();
    assert.match(page.url(), /#\/weir\/me/);
    assert.deepEqual(await page.getByRole("navigation").locator("a[href*='#/weir/']").allInnerTexts(), ["My account"]);
    await page.waitForLoadState("networkidle");
    assert.deepEqual(asked, []);
    assert.deepEqual(problems, []);
    await close();
  });

  test("passwords, which are of its own console, are not spoken of", async () => {
    const { page, close } = await open("weir/me");
    await page.getByRole("heading", { name: "Your usage" }).waitFor();
    assert.equal(await page.getByText(/password/i).count(), 0);
    await page.goto(`${base}/#/weir/members`);
    await page.getByRole("button", { name: /Tomás Ortega/ }).click();
    await page.getByRole("menuitem", { name: /keys/i }).first().waitFor();
    assert.equal(await page.getByRole("menuitem", { name: /password/i }).count(), 0);
    await close();
  });

  test("a new key comes without an address that would lead to deck", async () => {
    const { page, close } = await open("weir/me");
    await page.route("**/api/weir/weir/v1/me/keys", (route) => (route.request().method() === "POST" ? route.fulfill({ json: { key: "sk-look" } }) : route.fallback()));
    await page.getByRole("button", { name: "Create key" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("laptop");
    await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
    await page.getByText("ANTHROPIC_BASE_URL=https://weir.example.com").waitFor();
    await page.getByText("This page does not know weir's address").waitFor();
    assert.ok(!(await page.locator("pre").innerText()).includes(new URL(base).host));
    await close();
  });
});

describe("coffer, which has a session of its own", { concurrency: 3 }, () => {
  // tokens are the requests for tokens of a page and those it opens.
  const tokens = (page: Page) => {
    const asked: (string | null)[][] = [];
    page.context().on("request", (r) => {
      if (!r.url().endsWith("/oauth2/token")) return;
      const form = new URLSearchParams(r.postData() ?? "");
      asked.push([form.get("client_id"), form.get("organization")]);
    });
    return asked;
  };
  const kept = (page: Page, of: string) => page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)!) as { access_token: string; client_id: string }, `deck.${of}`);
  const switcher = (page: Page, name: string) => page.getByRole("button", { name: `Credentials of: ${name}. Switch` });

  test("an organization is picked above its pages, and its calls are that one's", async () => {
    const { page, problems, close } = await open("coffer/credentials");
    const asked = tokens(page);
    const main = await kept(page, "session");
    await switcher(page, "My own").click();
    await page.getByRole("menuitem", { name: "Harbor Logistics" }).click();
    await page.waitForURL((u) => u.hash === "#/coffer");
    await switcher(page, "Harbor Logistics Partner Portal").waitFor();
    await page.getByRole("heading", { name: "Approvals", level: 1 }).waitFor();
    await page.locator("tbody tr").first().waitFor();
    assert.equal(await page.locator("tbody tr").count(), 1);
    const { client_id: machines, access_token } = await kept(page, "coffer.session");
    assert.notEqual(machines, shop, "the Coffer management registration is separate from the bookstore app");
    assert.deepEqual(asked, [[machines, harbor]]);
    assert.equal(access_token, `look.${harbor}`);
    // deck's own session, which the other services share, is as it was.
    assert.deepEqual(await kept(page, "session"), main);
    assert.notEqual(main.client_id, machines);
    const sent = page.waitForRequest(/api\/till\/v1\/payments/);
    await pickAppService(page, /^Payments.*till/);
    await page.getByRole("navigation").getByRole("link", { name: "Payments" }).last().click();
    assert.equal(await (await sent).headerValue("authorization"), "Bearer look");
    // The card on the first page is of the same organization, and says so.
    await page.goto(`${base}/#/`);
    await showAllServices(page);
    await card(page, "Secrets").getByText("Credentials of: Harbor Logistics Partner Portal").waitFor();
    await card(page, "Secrets").getByText("1 waiting for a decision").waitFor();
    await page.goto(`${base}/#/coffer`);
    await switcher(page, "Harbor Logistics Partner Portal").click();
    await page.getByRole("menuitem", { name: "My own" }).click();
    await switcher(page, "My own").waitFor();
    await page.getByText("Nothing waits for a decision.").waitFor();
    assert.deepEqual(asked.slice(1), [[machines, ""]]);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a reload stays in the organization, and a new tab goes to it once", async () => {
    const { page, close } = await open("coffer");
    await switcher(page, "My own").click();
    await page.getByRole("menuitem", { name: "山隅书店" }).click();
    await switcher(page, "山隅书店").waitFor();
    const asked = tokens(page);
    await page.reload();
    await switcher(page, "山隅书店").waitFor();
    assert.equal(asked.length, 0);
    const next = await page.context().newPage();
    await next.goto(`${base}/#/coffer/approvals/${call}`);
    await next.getByRole("button", { name: "Approve", exact: true }).waitFor();
    await shut(next);
    await switcher(next, "山隅书店").waitFor();
    assert.deepEqual(asked.map(([, organization]) => organization), [null, null, bookstore], "two sign-ins, and the switch");
    await close();
  });

  test("an organization that ward refuses changes nothing, and is said", async () => {
    const { page, close } = await open("coffer");
    await switcher(page, "My own").click();
    await page.route("**/oauth2/token", (route) => route.fulfill({ status: 403, json: { error: "invalid_request", error_description: "not a member" } }));
    await page.getByRole("menuitem", { name: "Harbor Logistics" }).click();
    await page.locator("[data-sonner-toast]").waitFor();
    await switcher(page, "My own").waitFor();
    assert.equal((await kept(page, "coffer.session")).access_token, "look.");
    await close();
  });

  test("who manages nothing in an organization is led out of it", async () => {
    const { page, problems, close } = await open("coffer");
    await page.route("**/api/coffer/v1/me", async (route) => {
      const me = await (await route.fetch()).json();
      await route.fulfill({ json: { ...me, manager: me.organization_id !== harbor } });
    });
    await switcher(page, "My own").click();
    await page.getByRole("menuitem", { name: "Harbor Logistics" }).click();
    await page.getByRole("heading", { name: "No access here", level: 1 }).waitFor();
    await page.getByText("neither an administrator nor an approver of Harbor").waitFor();
    await sound({ page, problems });
    // Nor does it leave the rail, or there would be no way back.
    await page.reload();
    await page.getByRole("heading", { name: "No access here", level: 1 }).waitFor();
    await page.goto(`${base}/#/`);
    await showAllServices(page);
    await card(page, "Secrets").getByText("neither an administrator nor an approver of Harbor").waitFor();
    await page.goto(`${base}/#/coffer`);
    await page.getByRole("button", { name: "Go to 山隅书店" }).click();
    await switcher(page, "山隅书店").waitFor();
    await page.getByRole("heading", { name: "Approvals", level: 1 }).waitFor();
    await close();
  });

  test("its session ends without deck's, and is begun again", async () => {
    const { page, close } = await open("coffer");
    await switcher(page, "My own").waitFor();
    const main = await kept(page, "session");
    await page.route("**/api/coffer/v1/grants*", (route) => route.fulfill({ status: 401, json: { status: 401 } }));
    // Ward no longer renews it, but lets the operator in again.
    await page.route("**/oauth2/token", (route) => (route.request().postData()?.includes("refresh_token=") ? route.fulfill({ status: 400, json: { error: "invalid_grant" } }) : route.fallback()));
    const signIn = page.waitForRequest(/oauth2\/authorize/);
    await page.getByRole("navigation").getByRole("link", { name: "Grants" }).click();
    const machines = new URL((await signIn).url()).searchParams.get("client_id");
    await page.waitForFunction(() => sessionStorage.getItem("deck.coffer.session") && !location.search);
    assert.equal((await kept(page, "coffer.session")).client_id, machines);
    assert.deepEqual(await kept(page, "session"), main);
    await close();
  });

  test("a session that ended while the page was closed leaves the others standing", async () => {
    const { page, close } = await open("coffer");
    await switcher(page, "My own").waitFor();
    await page.route("**/api/coffer/v1/me", (route) => route.fulfill({ status: 401, json: { status: 401 } }));
    await page.route("**/oauth2/token", (route) => route.fulfill({ status: 400, json: { error: "invalid_grant" } }));
    await page.goto(`${base}/#/`);
    await page.reload();
    await showAllServices(page);
    await card(page, "Secrets").getByText("sign-in of its own").waitFor();
    await card(page, "Payments").getByRole("link", { name: "See disputes" }).first().waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("deck.coffer.session")), null);
    await close();
  });
});

describe("going around", { concurrency: 3 }, () => {
  test("Back leads through deck and a console as through one", async () => {
    const { page, problems, close } = await open("");
    await page.getByRole("link", { name: "See disputes" }).first().click();
    await page.getByRole("heading", { name: "Disputes", level: 1 }).waitFor();
    await page.getByRole("navigation").getByRole("link", { name: "Subscriptions" }).click();
    await page.getByRole("heading", { name: "Subscriptions", level: 1 }).waitFor();
    await page.goBack();
    await page.getByRole("heading", { name: "Disputes", level: 1 }).waitFor();
    await page.goBack();
    await page.getByRole("button", { name: /^Needs attention/, pressed: true }).waitFor();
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
    await page.getByRole("region", { name: "Account" }).getByText("yanqiu.zhou@example.com").waitFor();
    await page.getByRole("region", { name: "Machines" }).getByRole("link", { name: "库存同步" }).waitFor();
    await page.getByRole("region", { name: "Preferences for notifications" }).getByText("Asia/Shanghai").waitFor();
    const payments = page.getByRole("region", { name: "Payments" }).last();
    await payments.getByText("The Winter Catalogue, hardcover").waitFor();
    await shut(page);
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name: "Fieldnotes" }).click();
    await page.getByRole("link", { name: /周砚秋/ }).click();
    await page.waitForURL((u) => u.hash.startsWith(`#/people/${notes}/${buyer}`));
    await page.getByRole("link", { name: "Statement" }).click();
    await page.waitForURL((u) => u.hash === `#/till/credit/${notes}/${buyer}`);
    assert.deepEqual(problems, []);
    await close();
  });

  test("the notices of a person are listed in bell without their ID in the address", async () => {
    const { page, problems, close } = await open(`people/${shop}/${buyer}`);
    await page.getByRole("link", { name: "All notifications" }).click();
    await page.waitForURL((u) => u.hash === `#/bell/apps/${shop}/notifications`);
    await page.waitForFunction((id) => document.querySelectorAll("tbody tr").length > 0 && [...document.querySelectorAll("tbody tr")].every((r) => r.textContent?.includes(id)), buyer);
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
    await page.getByRole("heading", { name: "支付记录", level: 1 }).waitFor();
    await page.getByRole("navigation").getByRole("link", { name: "争议" }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    assert.equal(await page.title(), "支付记录 · 支付");
    const services = page.getByRole("region", { name: "应用服务" });
    await services.getByRole("link", { name: "支付" }).waitFor();
    assert.doesNotMatch(await services.innerText(), /\b(till|bell|beacon|murmur|crate|lark)\b/i);
    await page.getByRole("button", { name: "切换到英语" }).click();
    await page.getByRole("heading", { name: "Payments", level: 1 }).waitFor();
    await page.getByRole("button", { name: "Switch to 中文" }).click();
    await page.getByRole("heading", { name: "支付记录", level: 1 }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "支付记录", level: 1 }).waitFor();
    await close();
  });

  test("on a phone the sheet picks a service and the page links stay in the content", async () => {
    const { page, close } = await open("", looks[2]);
    await page.locator("[data-slot=sidebar-trigger]").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("region", { name: "应用服务" }).getByRole("link", { name: "支付" }).click();
    await sheet.waitFor({ state: "hidden" });
    await page.getByRole("navigation", { name: "支付页面导航" }).getByRole("link", { name: "争议", exact: true }).click();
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
    await page.waitForFunction(() => !sessionStorage.getItem("deck.session"));
    await close();
  });

  test("signing out ends every session", async () => {
    const { page, close } = await open("till", {}, "apart");
    await page.getByRole("region", { name: "To do" }).waitFor();
    // The made-up ward lets everyone in again at once.
    await page.route("**/oauth2/authorize*", (route) => route.abort());
    await page.getByRole("button", { name: /林夏/ }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForFunction(() => !sessionStorage.getItem("deck.session") && !sessionStorage.getItem("deck.till.session"));
    await close();
  });
});

test("Operations: create, extend and end an Atoll lease and read a container sample", async (t) => {
  const { page, close, problems } = await open("atoll", looks[1]);
  t.after(close);
  const dialog = page.getByRole("dialog");
  const created = page.waitForResponse((res) => res.request().method() === "POST" && res.url().endsWith("/v1/leases"));
  await page.getByRole("button", { name: "创建", exact: true }).first().click();
  await dialog.getByRole("button", { name: "创建", exact: true }).click();
  const response = await created;
  assert.ok(response.request().headers()["idempotency-key"]);
  const { id } = await response.json();
  const row = page.locator("main li").filter({ hasText: id });
  await row.getByRole("button", { name: "延长" }).click();
  const extended = page.waitForResponse((r) => r.url().endsWith(`/${id}/extend`));
  await dialog.getByRole("button", { name: "延长", exact: true }).click();
  assert.equal((await extended).status(), 200);
  await row.getByRole("button", { name: "结束" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "结束", exact: true }).click();
  await row.getByText("已结束", { exact: true }).waitFor();
  await page.getByRole("navigation").getByRole("link", { name: "容器", exact: true }).click();
  await page.getByRole("heading", { name: "资源使用率" }).waitFor();
  assert.equal(await page.getByRole("meter").count(), 2);
  assert.deepEqual(problems, []);
});

test("Operations: follow the scheduler and inspect a Tug dependency", async (t) => {
  const { page, close, problems } = await open("crew", looks[1]);
  t.after(close);
  await page.getByRole("heading", { name: "执行器会话" }).waitFor();
  await page.getByLabel("搜索执行器或命令标识").fill("worker-east");
  await page.getByText("worker-west", { exact: true }).waitFor({ state: "hidden" });
  await page.getByRole("navigation").getByRole("link", { name: "流程", exact: true }).click();
  await page.getByLabel("搜索流程标识、类型或事件").fill("ack");
  await page.getByText(/crew:fleet.agent.*ack/).waitFor();
  await page.getByRole("navigation").getByRole("link", { name: "服务状态", exact: true }).click();
  await page.locator('[data-slot="disclosure-trigger"]').filter({ hasText: "ward" }).click();
  await page.getByText("atoll, bell, quay").waitFor();
  assert.deepEqual(problems, []);
});

test("Fleet opens in deck with the shared session", async (t) => {
  const { page, close, problems } = await open("", { locale: "zh-CN" });
  t.after(close);
  await showAllServices(page);
  const summary = card(page, "智能体工作台");
  assert.equal(await summary.locator('dt:text-is("在线") + dd').innerText(), "2");
  await summary.getByRole("link").click();
  await page.getByRole("heading", { name: "运行概览", level: 1 }).waitFor();
  await page.getByText("worker-east", { exact: true }).first().waitFor();
  await page.getByRole("link", { name: "智能体", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name: /代码审阅/ }).click();
  await page.getByRole("link", { name: "资源采样", exact: true }).click();
  await page.getByRole("region", { name: "沙箱工作容器" }).getByText("采样正常").waitFor();
  await page.getByRole("link", { name: "返回智能体目录", exact: true }).click();
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("新建智能体");
  assert.equal(await page.locator("input[name=workspace]").inputValue(), "/work");
  await page.locator("input[name=name]").fill("预览助手");
  await click("保存");
  await page.getByRole("heading", { name: "预览助手" }).waitFor();
  await click("启动");
  await page.getByRole("link", { name: "最近事件", exact: true }).click();
  await page.getByLabel("任务内容").fill("检查发布记录");
  await click("发送任务");
  await click("取消任务");
  await page.getByText("任务已取消").waitFor();
  for (const action of ["停止", "删除"]) {
    await click(action);
    await page.getByRole("dialog").getByRole("button", { name: action }).click();
  }
  await page.getByRole("heading", { name: "预览助手" }).waitFor({ state: "detached" });
  assert.deepEqual(problems, []);
});

test("Berth opens from the Deck home and installs a personal plugin", async (t) => {
  const { page, close, problems } = await open("", { locale: "zh-CN" });
  t.after(close);
  await showAllServices(page);
  await card(page, "插件").getByRole("link").click();
  await page.getByRole("heading", { name: "插件市场" }).waitFor();
  await page.getByRole("searchbox", { name: "搜索插件" }).fill("observatory");
  await page.getByRole("button", { name: "查看详情" }).click();
  await page.getByRole("checkbox", { name: "安装后保持停用" }).check();
  await page.getByRole("button", { name: "个人 · 安装", exact: true }).click();
  await page.getByRole("link", { name: "已安装", exact: true }).click();
  await page.getByRole("heading", { name: "Observatory" }).waitFor();
  await page.locator("section").filter({ hasText: "Observatory" }).getByText("已停用", { exact: true }).first().waitFor();
  assert.deepEqual(problems, []);
});

test("Chinese service breadcrumbs use localized names", async () => {
  for (const [address, label] of [["beacon/sources", "增长与运营"], ["berth/approvals", "插件"], ["parley", "应用服务"]]) {
    const { page, close } = await open(address, { locale: "zh-CN" }, "", shop);
    try {
      const crumbs = page.locator('[data-slot="breadcrumb"]');
      await crumbs.getByText(label, { exact: true }).waitFor();
      assert.doesNotMatch(await crumbs.innerText(), /\b(Beacon|Berth|Parley)\b/i);
    } finally {
      await close();
    }
  }
});

test("Berth keeps cancelled calls in history without decision controls", async (t) => {
  const { page, close, problems } = await open("berth/approvals", { locale: "zh-CN" });
  t.after(close);
  await page.getByRole("button", { name: "批准并执行" }).waitFor();
  assert.equal(await page.getByText("已取消", { exact: true }).count(), 0);
  await page.getByRole("button", { name: "我的记录" }).click();
  const item = page.locator("section").filter({ has: page.getByRole("heading", { name: /withdrawn/ }) }).last();
  await item.getByText("已取消", { exact: true }).waitFor();
  assert.equal(await item.getByRole("button").count(), 0);
  assert.deepEqual(problems, []);
});

test("Berth hides privileged pages from ordinary users", async (t) => {
  const { page, close, problems } = await open("berth/sources", { locale: "zh-CN" }, "berth-viewer");
  t.after(close);
  await page.getByRole("heading", { name: "Notebook" }).waitFor();
  await page.getByRole("link", { name: "已安装", exact: true }).waitFor();
  assert.equal(await page.getByRole("link", { name: /插件源|应用策略|版本审核|投稿审核|提供方|市场设置/ }).count(), 0);
  assert.deepEqual(problems, []);
});

test("Fleet uses Berth's separate Ward session for plugin access", async (t) => {
  const { page, close, problems } = await open("fleet/agents?agent=review", { locale: "zh-CN" }, "berth-separate");
  t.after(close);
  const toggle = page.getByRole("button", { name: "插件与工具" });
  await toggle.click();
  await page.getByText("请先登录插件服务。").waitFor();
  await page.getByRole("link", { name: "进入插件服务" }).click();
  await page.getByRole("heading", { name: "Notebook" }).waitFor();
  await page.goto(`${base}/#/fleet/agents?agent=review`);
  await toggle.click();
  const change = page.waitForRequest((r) => r.method() === "PATCH" && r.url().endsWith("/installs/install-notebook"));
  await page.getByRole("button", { name: "关联插件", exact: true }).first().click();
  const request = await change;
  assert.equal(request.headers().authorization, "Bearer look-berth");
  assert.deepEqual(request.postDataJSON().agents, { "machine_0190a1b2-0000-7000-8000-0000000000a1": true });
  await page.getByRole("button", { name: "禁用关联" }).waitFor();
  assert.deepEqual(problems, []);
});

describe("session boundaries", { concurrency: 2 }, () => {
  async function expire(page: Page, service: string) {
    await page.evaluate((key) => {
      const session = JSON.parse(sessionStorage.getItem(key)!);
      sessionStorage.setItem(key, JSON.stringify({ ...session, expires_at: 0, refresh_token: undefined }));
    }, `deck.${service}.session`);
  }

  test("ward has its own sign-in and losing it while finding a user keeps deck signed in", async (t) => {
    const page = await browser.newPage({ locale: "en-US" });
    t.after(() => page.close());
    await page.route("**/config.json", (route) => route.fulfill({ json: {
      issuer: base, client_id: "look", services: { ward: { server: "/api/ward/", client_id: "look-admin" }, till: { server: "/api/till/" } },
    } }));
    const authorizations: (string | null)[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/oauth2/authorize?")) authorizations.push(new URL(r.url()).searchParams.get("client_id"));
    });
    await page.goto(`${base}/#/ward`);
    await page.waitForFunction(() => !!sessionStorage.getItem("deck.ward.session") && !location.search);
    assert.deepEqual(authorizations, ["look", "look-admin"]);
    await page.goto(`${base}/#/people`);
    await page.getByRole("heading", { name: "Find a user" }).waitFor();
    await page.waitForLoadState("networkidle");
    await expire(page, "ward");
    await page.goto(`${base}/#/people?q=zhouyanqiu`);
    await page.getByRole("link", { name: "Sign in to Identity & access" }).waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("deck.ward.session")), null);
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("deck.session")!).client_id), "look");
    assert.deepEqual(authorizations, ["look", "look-admin"]);
  });

  test("berth renews only its own session when a token expires before a request", async (t) => {
    const { page, close } = await open("berth", {}, "berth-separate");
    t.after(close);
    await page.getByRole("heading", { name: "Notebook" }).waitFor();
    await page.waitForLoadState("networkidle");
    const main = await page.evaluate(() => sessionStorage.getItem("deck.session"));
    await expire(page, "berth");
    const signIn = page.waitForRequest(/oauth2\/authorize/);
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    assert.equal(new URL((await signIn).url()).searchParams.get("client_id"), "look-berth");
    await page.waitForFunction(() => !!sessionStorage.getItem("deck.berth.session") && !location.search);
    await page.getByRole("heading", { name: "Notebook" }).waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("deck.session")), main);
  });

  test("a configured service refusing a direct link explains how to regain access", async (t) => {
    const { page, close, problems } = await open("quay", {}, "quay-denied");
    t.after(close);
    await page.getByRole("link", { name: "Back to the workspace" }).waitFor();
    await page.getByText(/This account cannot open/).waitFor();
    assert.equal(await page.locator('.deck-rail a[href$="#/quay"]').count(), 0);
    await sound({ page, problems });
  });

  for (const partial of [false, true]) {
    test(`an app list with ${partial ? "one failing source" : "no working source"} reports the problem and preserves the selection`, async (t) => {
      const page = await browser.newPage({ locale: "en-US" });
      t.after(() => page.close());
      await page.addInitScript(() => localStorage.setItem("deck.app", "selected-before-error"));
      await page.route("**/config.json", (route) => route.fulfill({ json: {
        issuer: base, client_id: "look", services: { till: { server: "/api/till/" }, ...(partial && { bell: { server: "/api/bell/" } }) },
      } }));
      let reads = 0;
      await page.route("**/api/till/v1/me", (route) => ++reads === 1 ? route.continue() : route.fulfill({ status: 503, json: { message: "Payments unavailable" } }));
      await page.goto(`${base}/#/apps`);
      await page.locator("main").getByRole("alert").filter({ hasText: "The apps of Payments could not be read" }).waitFor();
      assert.equal(await page.getByText("There is no app yet.").count(), 0);
      if (partial) {
        await picked(page, "selected-before-error");
        await page.locator("tbody tr").first().waitFor();
      } else {
        await page.getByRole("banner").getByText("selected-before-error").waitFor();
      }
    });
  }

  test("ward and operations share their access probes for the first read only", async (t) => {
    const page = await browser.newPage({ locale: "en-US" });
    t.after(() => page.close());
    const paths: string[] = [];
    page.on("request", (req) => paths.push(new URL(req.url()).pathname));
    const count = (path: string) => paths.filter((p) => p === path).length;
    // Keep the probe in flight until the operation itself asks for the data.
    const refresh = page.getByRole("button", { name: "Refresh", exact: true });
    await page.route("**/api/tug/api/tug", async (route) => {
      await refresh.waitFor();
      await route.continue();
    }, { times: 1 });
    await page.goto(`${base}/#/tug`);
    await refresh.waitFor();
    await page.waitForLoadState("networkidle");
    assert.equal(count("/api/ward/v1/apps"), 1);
    assert.equal(count("/api/tug/api/tug"), 1);
    const read = page.waitForResponse("**/api/tug/api/tug");
    await refresh.click();
    assert.ok((await read).ok());
    assert.equal(count("/api/tug/api/tug"), 2);
  });

  test("a failed operation probe can be retried on the page", async (t) => {
    const page = await browser.newPage({ locale: "en-US" });
    t.after(() => page.close());
    await page.route("**/api/tug/api/tug", (route) => route.fulfill({ status: 503, json: { status: 503 } }));
    await page.goto(`${base}/#/tug`);
    const main = page.locator("main");
    await main.getByRole("alert").filter({ hasText: "503" }).waitFor();
    await page.unroute("**/api/tug/api/tug");
    await main.getByRole("button", { name: "Refresh", exact: true }).click();
    await main.getByRole("alert").waitFor({ state: "detached" });
    await main.getByRole("heading", { name: "Local services" }).waitFor();
  });
});

test("machine kind, currency and experiment events accept both suggestions and custom text", async (t) => {
  const { page, close } = await open('ward/apps/' + shop + '/machines');
  t.after(close);
  const dialog = page.getByRole("dialog");
  const cases = [
    { path: "ward/apps/" + shop + "/machines", action: "Create machine", label: "Kind", prefix: "exe", custom: "lab-runner" },
    { path: "till/credit", action: "Grant credit", label: "Currency", prefix: "US", custom: "XTS" },
    { path: "mast/" + shop + "/prod/experiments", action: "New experiment", label: "Event", prefix: "", custom: "custom.completed" },
  ];
  for (const { path, action, label, prefix, custom } of cases) {
    await page.goto(base + "/#/" + path);
    await page.getByRole("button", { name: action, exact: true }).first().click();
    const input = dialog.getByRole("combobox", { name: label, exact: true });
    await input.fill(prefix);
    await input.press("ArrowDown");
    const option = page.getByRole("option").first();
    const suggested = await option.innerText();
    await option.click();
    assert.equal(await input.inputValue(), suggested);
    await input.fill(custom);
    await input.press("Tab");
    assert.equal(await input.inputValue(), custom);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  }
});

describe("beacon", () => {
  test("a selected app can export campaign QR codes, run a filtered funnel and open a different app", async (t) => {
    const { page, problems, close } = await open("beacon/links", {}, "", shop);
    t.after(close);
    const main = page.getByRole("main");
    await main.getByText("Poster", { exact: true }).waitFor();
    await sound({ page, problems });
    await main.getByRole("listitem").filter({ has: page.getByText("Poster", { exact: true }) }).getByRole("button", { name: "QR code" }).click();
    for (const type of ["SVG", "PNG"]) {
      const download = page.waitForEvent("download");
      await page.getByRole("dialog").getByRole("button", { name: type }).click();
      assert.equal((await download).suggestedFilename(), "preview." + type.toLowerCase());
    }
    await page.keyboard.press("Escape");
    const zip = page.waitForEvent("download");
    await main.getByRole("button", { name: /ZIP/ }).click();
    assert.equal((await zip).suggestedFilename(), "beacon-qr.zip");
    await page.goto(base + "/#/beacon/funnel");
    await main.getByText("ward.user.created", { exact: true }).waitFor();
    await chooseOption(page, main.getByRole("combobox", { name: "Channel", exact: true }), "Print");
    await chooseOption(page, main.getByRole("combobox", { name: "Distribution", exact: true }), "Personal referrals");
    await chooseOption(page, main.getByRole("combobox", { name: "Ward registration attribution", exact: true }), "First touch");
    await main.getByRole("textbox", { name: "From, Time" }).fill("09:17:36");
    await main.getByLabel("Event 3", { exact: true }).fill("custom_outcome");
    const submitted = page.waitForRequest((request) => request.url().includes("/api/beacon/v1/admin/funnel?"));
    await main.getByRole("button", { name: "Run report" }).click();
    const request = await submitted;
    assert.equal(new URL(request.url()).searchParams.get("app_id"), shop);
    assert.equal(request.postDataJSON().channel, "print");
    assert.equal(request.postDataJSON().referral, "true");
    assert.equal(new Date(request.postDataJSON().startTime).getUTCSeconds(), 36);
    assert.equal(request.postDataJSON().attribution, "first");
    assert.deepEqual(request.postDataJSON().steps, ["redirect", "landing", "custom_outcome"]);
    await main.getByText("custom_outcome", { exact: true }).waitFor();
    await sound({ page, problems });
    await page.goto(base + "/#/beacon");
    await main.getByText("Open day", { exact: true }).waitFor();
    await page.getByRole("button", { name: /Pick another/ }).click();
    await page.getByRole("option", { name: "Fieldnotes" }).click();
    await main.getByText("No records", { exact: true }).waitFor();
    assert.equal(await main.getByText("Open day", { exact: true }).count(), 0);
    assert.deepEqual(problems, []);
  });

  test("create resources in an isolated app and confirm irreversible revocation", async (t) => {
    const { page, problems, close } = await open("beacon/sources", {}, "beacon-empty", notes);
    t.after(close);
    const main = page.getByRole("main"), dialog = page.getByRole("dialog");
    async function create(label: string, name: string, fill?: () => Promise<unknown>) {
      await main.getByRole("region", { name: label, exact: true }).getByRole("button", { name: "New" }).click();
      await dialog.getByLabel("Name", { exact: true }).fill(name);
      await fill?.();
      await dialog.getByRole("button", { name: "Save" }).click();
      await main.getByText(name, { exact: true }).waitFor();
    }
    await create("Channels", "Broadcast");
    await create("Placements", "Slot A", () => chooseOption(page, dialog.getByRole("combobox", { name: "Channel", exact: true }), "Broadcast"));
    await page.goto(base + "/#/beacon");
    await create("Campaigns", "Exhibition", () => chooseOption(page, dialog.getByRole("combobox", { name: "Destination", exact: true }), "https://example.org/"));
    await page.goto(base + "/#/beacon/links");
    await create("Short links", "Launch", async () => {
      await chooseOption(page, dialog.getByRole("combobox", { name: "Campaign", exact: true }), "Exhibition");
      await chooseOption(page, dialog.getByRole("combobox", { name: "Placement", exact: true }), "Broadcast · Slot A");
      await dialog.getByRole("checkbox").check();
    });
    await main.getByText(/Referrals enabled/).waitFor();
    await main.getByRole("button", { name: "Edit" }).click();
    assert.equal(await dialog.getByLabel("Placement").isDisabled(), true);
    await chooseOption(page, dialog.getByRole("combobox", { name: "Status", exact: true }), "Revoked");
    assert.equal(await dialog.locator("form").evaluate((form) => (form as HTMLFormElement).checkValidity()), false);
    await dialog.getByRole("checkbox", { name: /Permanently revoke/ }).check();
    await dialog.getByRole("button", { name: "Revoke" }).click();
    await main.getByText("Revoked").waitFor();
    assert.equal(await main.getByRole("button", { name: "QR code" }).count(), 0);
    assert.deepEqual(problems, []);
  });
});

test("parley selects an app, refreshes its meetings and clears them when access changes", async (t) => {
  const { page, problems, close } = await open("services");
  t.after(close);
  const main = page.getByRole("main");
  await main.getByRole("link", { name: /Audio, video and meetings parley/i }).click();
  await page.waitForURL(u => u.hash === "#/parley");
  await main.getByRole("button", { name: "Choose an app", exact: true }).click();
  await page.getByRole("combobox", { name: "Search by app name or ID" }).fill("8d43");
  await page.getByRole("option", { name: /山隅书店/ }).click();
  await main.getByText("Editorial review", { exact: true }).waitFor();
  const fetched = page.waitForRequest((r) => r.url().includes("/api/parley/v1/admin/overview?"));
  await main.getByRole("button", { name: "Refresh", exact: true }).click();
  assert.equal(new URL((await fetched).url()).searchParams.get("app_id"), shop);
  await page.getByRole("button", { name: /Pick another/ }).click();
  await page.getByRole("option", { name: "Fieldnotes" }).click();
  await main.getByText("You do not have access to rooms for this app. Choose another app.").waitFor();
  assert.equal(await main.getByText("Editorial review", { exact: true }).count(), 0);
  await page.waitForLoadState("networkidle");
  const tenants = await page.evaluate(() => performance.getEntriesByType("resource").map(e => new URL(e.name)).filter(u => u.pathname.endsWith("/parley/v1/admin/overview")).map(u => u.searchParams.get("app_id")));
  assert.deepEqual([...new Set(tenants)], [shop]);
  assert.deepEqual(problems, []);
});

test("parley shows an empty meeting list for an authorized app", async (t) => {
  const { page, problems, close } = await open("parley", {}, "parley-empty", shop);
  t.after(close);
  await page.getByRole("main").getByText("No rooms yet.", { exact: true }).waitFor();
  await sound({ page, problems });
});

test("parley pages through history, filters rooms and inspects published tracks", async t => {
  const { page, problems, close } = await open("parley", {}, "", shop);
  t.after(close);
  const main = page.getByRole("main");
  const button = (name: string) => main.getByRole("button", { name, exact: true });
  const search = main.getByRole("searchbox", { name: "Room title or ID" });
  await button("Editorial review").click();
  const detail = page.getByRole("dialog");
  await detail.getByText("editor", { exact: true }).waitFor();
  for (const text of ["Microphone", "Camera", "Screen share", "No published tracks"]) await detail.getByText(text, {exact: true}).waitFor();
  await detail.getByText("Camera from editor · Transport connected · First media in 315 ms (TURN relay)").waitFor();
  await detail.getByText("Microphone from editor · Transport not connected · No decoding report from receiver").waitFor();
  await page.route("**/presence?*", r => r.fulfill({ status: 503, json: { code: "PARLEY_UNAVAILABLE" } }));
  await detail.getByRole("button", { name: "Refresh activity" }).click();
  await detail.getByRole("alert").getByText("Media activity could not be verified.").waitFor();
  await detail.getByText(/2 connections · Sampled/).waitFor();
  await page.unroute("**/presence?*");
  await page.route("**/presence?*", r => r.fulfill({ status: 403, json: {} }));
  await detail.getByRole("button", { name: "Refresh activity" }).click();
  await detail.getByRole("alert").getByText("This room is no longer available to this account.").waitFor();
  assert.equal(await detail.getByText("editor", {exact: true}).count(), 0);
  await page.unroute("**/presence?*");
  await page.route("**/presence?*", r => r.fulfill({ status: 503, json: {} }));
  await detail.getByRole("button", { name: "Refresh activity" }).click();
  await detail.getByRole("button", { name: "Refresh activity", disabled: false }).waitFor();
  assert.equal(await detail.getByText("editor", {exact: true}).count(), 0);
  await page.keyboard.press("Escape");
  await page.unroute("**/presence?*");
  await button("Next").click();
  await main.getByText("Page 2", { exact: true }).waitFor();
  await button("Archive 21").waitFor();
  await button("Previous").click();
  await button("Editorial review").waitFor();
  await search.fill("archive 23");
  await search.press("Enter");
  await button("Archive 23").click();
  await detail.getByText("Media activity is available only for open rooms.").waitFor();
  assert.equal(await detail.getByRole("button", { name: "Refresh activity" }).count(), 0);
  await page.keyboard.press("Escape");
  await button("Clear filters").click();
  await main.getByRole("combobox", { name: "Room type" }).click();
  await page.getByRole("option", { name: "Guest voice call" }).click();
  await main.getByRole("combobox", { name: "Room status" }).click();
  await page.getByRole("option", { name: "Open", exact: true }).click();
  await button("Reader hotline").click();
  await detail.getByText("Track information unavailable").waitFor();
  await page.keyboard.press("Escape");
  await search.fill("no matching title");
  await search.press("Enter");
  await main.getByText("No rooms match these filters.").waitFor();
  await button("Clear filters").click();
  await button("Audio rehearsal").click();
  await detail.getByText("No active media room on the RTC node.").waitFor();
  await page.keyboard.press("Escape");
  await sound({page, problems});
});

test("parley keeps room details usable on a Chinese phone layout", async t => {
  const { page, problems, close } = await open("parley", looks[2], "", shop);
  t.after(close);
  const trigger = page.getByRole("button", { name: "Editorial review", exact: true });
  await page.getByRole("heading", { name: "音视频与会议", exact: true, level: 1 }).waitFor();
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("屏幕共享", { exact: true }).waitFor();
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.deepEqual(await audit(page), []);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await page.waitForFunction(() => document.activeElement?.textContent === "Editorial review");
  assert.deepEqual(problems, []);
});


test("parley links a room identity to an app user and removes it from the profile", async t => {
  const { page, problems, close } = await open("parley", {}, "", shop);
  t.after(close);
  let roomLists = 0;
  page.on("request", req => {
    if (req.method() === "GET" && new URL(req.url()).pathname === "/api/parley/v1/admin/sessions") roomLists++;
  });
  await page.getByRole("button", {name:"Editorial review", exact:true}).click();
  const detail = page.getByRole("dialog");
  await detail.getByRole("button", {name:"Link user", exact:true}).click();
  await detail.getByRole("textbox").fill(buyer);
  await detail.getByRole("button", {name:"Find user"}).click();
  const listsBeforeLink = roomLists;
  await detail.getByRole("button", {name:"Confirm link"}).click();
  await detail.getByRole("link", {name:"View user profile"}).click();
  assert.equal(roomLists, listsBeforeLink, "linking a user does not refetch the general room list");
  await page.waitForURL(u => u.hash === "#/people/" + shop + "/" + buyer);
  const rooms = page.getByRole("region", {name:"Linked rooms", exact:true});
  await rooms.getByRole("button", {name:"Editorial review"}).waitFor();
  assert.equal(await rooms.getByRole("listitem").count(), 1);
  await rooms.getByRole("button", {name:"Editorial review"}).click();
  await detail.getByRole("button", {name:"Unlink user"}).click();
  await detail.getByRole("button", {name:"Confirm unlink"}).click();
  await rooms.getByText("No rooms are linked to this user yet.").waitFor();
  assert.deepEqual(problems, []);
});

test("parley read-only operators can inspect identities without modifying links", async t => {
  const { page, close } = await open("parley", {}, "parley-viewer", shop);
  t.after(close);
  await page.getByRole("button", {name:"Editorial review", exact:true}).click();
  const people = page.getByRole("region", {name:"Linked users"});
  await people.getByText("owner-0001").waitFor();
  assert.equal(await people.getByRole("button").count(), 0);
});
