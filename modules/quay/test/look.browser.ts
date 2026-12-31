/*
 * Builds the console and opens it on the made-up data of look/, under the
 * policy it is served with: every page in both languages and schemes, at three
 * widths, through axe; its other states; and what people come to do, from
 * finding where an address goes to publishing and rolling back.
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
const pages = ["", "routes", "routes/weir-models", "routes/~new", "clusters", "clusters/weir", "providers", "providers/ward", "client_policies", "client_policies/apps", "site_sets", "site_sets/edge", "draft", "revisions", "revisions/6", "revisions/1", "gateways", "audit", "audit?kind=route&from=2026-01-01", "nowhere"];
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
  dist = await mkdtemp(path.join(tmpdir(), "quay-look-"));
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

// open is a new browser at a page of the console, signed in with a key, with
// what went wrong.
async function open(address: string, look: BrowserContextOptions = {}, state = "") {
  const context = await browser.newContext({ locale: "en-US", reducedMotion: "reduce", ...look });
  if (state) await context.addCookies([{ name: "look", value: state, url: base }]);
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && !/status of [45]/.test(m.text()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.addInitScript(() => sessionStorage.setItem("quay.credential", JSON.stringify({ kind: "key", token: "look" })));
  await page.goto(`${base}/#/${address}`);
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
      // Without a skip link, axe takes a page below the fold of the sidebar,
      // whose address is in the hash, for one.
      rules: { "target-size": { enabled: false }, "skip-link": { enabled: false }, region: { enabled: !document.querySelector("[role=menu],[role=listbox],[data-sonner-toast]") } },
    });
    // Scrolled out of sight in a dialog, a link to a page, whose address begins
    // with a hash, is taken for a skip link.
    const route = (v: { id: string }, n: { html: string }) => v.id === "skip-link" && /href="[^"]*#\//.test(n.html);
    return violations.flatMap((v: { id: string; nodes: { target: string[]; html: string; failureSummary: string }[] }) => v.nodes.filter((n) => !route(v, n)).map((n) => `${v.id} ${n.target}: ${n.failureSummary.split("\n")[1]}`));
  });
}

async function sound({ page, problems }: { page: Page; problems: string[] }) {
  // An address of a record opens it over its list.
  if (/#\/(routes|clusters|providers|client_policies|site_sets|revisions)\/[^/?]/.test(page.url())) await page.locator("[data-slot=record]").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing runs off the side");
  assert.equal(await page.locator("h1").count(), 1, "one h1");
  assert.deepEqual(await audit(page), []);
  assert.deepEqual(problems, []);
}

describe("every page", { concurrency: 2 }, () => {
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
      for (const state of ["empty", "error", "slow", "broken", "viewer"]) {
        test(`when the control plane is ${state}`, async () => {
          for (const address of ["", "routes", "draft", ...(state === "viewer" ? ["routes/weir-models"] : [])]) {
            const opened = await open(address, look, state);
            if (state !== "slow") await opened.page.waitForLoadState("networkidle");
            await sound(opened);
            await opened.close();
          }
        });
      }
    });
  }
});

const node = (page: Page, name: RegExp) => page.getByRole("button", { name }).first();

describe("what people come to do", () => {
  test("an address says which route takes it, and which takes other methods", async () => {
    const { page, close } = await open("");
    const box = page.getByRole("textbox", { name: "Search, or paste an address" });
    await box.fill("https://weir.harbor.example.com/v1/messages");
    await page.getByText("POST goes to weir-messages.").waitFor();
    await page.getByRole("link", { name: "weir-models", exact: true }).waitFor();
    await box.fill("https://ward.harbor.example.com/nothing/here?x=1");
    await page.getByRole("link", { name: "ward-console", exact: true }).waitFor();
    await close();
  });

  test("an address that no route takes leads to a new route with it filled in", async () => {
    const { page, close } = await open("routes");
    await page.getByRole("textbox", { name: "Search, or paste an address" }).fill("https://pay.harbor.example.com/v2");
    await page.getByRole("link", { name: "Make a route for it" }).click();
    await page.getByLabel("Hosts").waitFor();
    assert.equal(await page.getByLabel("Hosts").inputValue(), "pay.harbor.example.com");
    assert.equal(await page.getByLabel("Path", { exact: true }).inputValue(), "/v2");
    // The picture follows the form, and says what is missing.
    await node(page, /^No cluster yet/).waitFor();
    await page.getByRole("button", { name: "Public", exact: true }).click();
    await node(page, /^Public.*No rate limit/).waitFor();
    await close();
  });

  test("a step of a route leads to its settings, and the focus with it", async () => {
    const { page, close } = await open("routes/weir-models");
    await page.waitForLoadState("networkidle");
    const record = page.locator("[data-slot=record]");
    const gate = record.getByRole("button", { name: /^service-keys.*Per caller/, expanded: false });
    await gate.press("Enter");
    await page.getByRole("button", { name: "Change limits" }).press("Enter");
    await page.waitForFunction(() => document.activeElement?.closest("section")?.getAttribute("aria-label") === "Rate limits");
    await close();
  });

  test("the draft shows where requests move, before and after", async () => {
    const { page, close } = await open("draft");
    const flow = page.getByRole("region", { name: "What moves" });
    await flow.getByText("100→90%").waitFor();
    await flow.getByRole("button", { name: "Before" }).click();
    await flow.getByText("100→90%").waitFor({ state: "detached" });
    assert.equal(await node(page, /^weir-next/).count(), 0);
    await flow.getByRole("button", { name: "After" }).click();
    await node(page, /^weir-next/).waitFor();
    assert.equal(await node(page, /^\/v1\/events/).count(), 0);
    await close();
  });

  test("client policies and ordered site rules publish with a route binding", async () => {
    const { page, problems, close } = await open("client_policies/~new");
    const save = async (resource: string) => {
      const response = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/resources/" + resource));
      await page.getByRole("button", { name: "Save to draft" }).click();
      const result = await response;
      assert.ok(result.ok());
      return result.json();
    };
    try {
      await page.getByLabel("Name", { exact: true }).fill("mobile");
      await page.getByLabel("Platform name").fill("android");
      await page.getByLabel("Minimum version").fill("2.1");
      assert.deepEqual((await save("client_policy/mobile")).spec.platforms, { android: { minimum: "2.1" } });
      await page.waitForURL("**/#/client_policies/mobile");
      await page.goto(`${base}/#/site_sets/~new`);
      await page.getByLabel("Name", { exact: true }).fill("public");
      await page.getByLabel("Host", { exact: true }).fill("blocked.example.org");
      await page.getByRole("button", { name: "Add rule" }).click();
      await page.getByRole("combobox", { name: "Action" }).last().click();
      await page.getByRole("option", { name: "Route through gateway" }).click();
      assert.deepEqual((await save("site_set/public")).spec.sites, [{ action: "deny", host: "blocked.example.org" }, { action: "gateway" }]);
      await page.waitForURL("**/#/site_sets/public");
      await page.goto(`${base}/#/routes/weir-models`);
      await page.getByRole("combobox", { name: "Client policy" }).click();
      await page.getByRole("option", { name: "mobile" }).click();
      const route = await save("route/weir-models");
      assert.equal(route.spec.plugins.client_policy, "mobile");
      await page.getByText(`Version ${route.version}`, { exact: true }).waitFor();
      await page.goto(`${base}/#/draft`);
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      const dialog = page.getByRole("dialog");
      assert.match(await dialog.getByLabel("Message").inputValue(), /Add client policy mobile.*Add site set public/);
      await dialog.getByRole("button", { name: "Publish" }).click();
      await page.getByRole("heading", { name: "Revision 7" }).waitFor();
      assert.deepEqual(problems, []);
    } finally {
      await page.request.get(`${base}/look/reset`);
      await close();
    }
  });

  // This one changes what the server keeps, and puts it back.
  test("a draft is published with a message made of its changes, and rolled back from the list", async () => {
    const { page, problems, close } = await open("draft");
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    const dialog = page.getByRole("dialog");
    assert.equal(await dialog.getByLabel("Message").inputValue(), "Change route auth-token, weir-models; Remove route mast-events; Add cluster weir-next");
    assert.deepEqual(await audit(page), []);
    await dialog.getByRole("button", { name: "Publish" }).click();
    await page.getByRole("heading", { name: "Revision 7" }).waitFor();
    await page.goto(`${base}/#/revisions`);
    await page.getByRole("button", { name: "Roll back to revision 6" }).click();
    await dialog.getByText("4 changes against the active revision:").waitFor();
    assert.deepEqual(await audit(page), []);
    await dialog.getByRole("button", { name: "Roll back" }).click();
    await page.getByRole("heading", { name: "Revision 8" }).waitFor();
    await page.request.get(`${base}/look/reset`);
    assert.deepEqual(problems, []);
    await close();
  });

  // edit is another editor's change to the draft.
  async function edit(page: Page, max_requests: number) {
    const at = `${base}/v1/resources/cluster/quay-control`;
    const { spec, version } = await (await page.request.get(at)).json();
    assert.ok((await page.request.put(at, { data: { spec: { ...spec, max_requests }, version } })).ok());
  }
  const active = async (page: Page): Promise<number> => (await (await page.request.get(`${base}/v1/overview`)).json()).active.number;

  test("a draft that changed since the dialog opened is reviewed again before it is published or discarded", async () => {
    const { page, problems, close } = await open("draft");
    try {
      const dialog = page.getByRole("dialog");
      const publish = page.getByRole("button", { name: "Publish", exact: true });
      const refused = page.getByText(/The draft changed since you reviewed it/).first();
      await publish.click();
      await edit(page, 501);
      await dialog.getByRole("button", { name: "Publish" }).click();
      await dialog.waitFor({ state: "hidden" });
      await refused.waitFor();
      assert.equal(await active(page), 6);
      // The page reads the draft again and shows what is new in it.
      await page.getByText("5 resources differ").waitFor();

      // Read again behind the open dialog, it still is not what was reviewed.
      await publish.click();
      await dialog.getByText(/Publishes 5 changes/).waitFor();
      await edit(page, 502);
      const sent: string[] = [];
      page.on("request", (r) => r.method() === "POST" && r.url().endsWith("/v1/revisions") && sent.push(r.postDataJSON().draft_sha256));
      await page.clock.setFixedTime(Date.now() + 60_000);
      const [read] = await Promise.all([page.waitForResponse((r) => r.url().endsWith("/v1/draft")), page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")))]);
      const { sha256 } = await read.json();
      await page.getByText(sha256.slice(0, 12)).first().waitFor({ state: "attached" });
      await dialog.getByRole("button", { name: "Publish" }).click();
      await dialog.waitFor({ state: "hidden" });
      assert.equal(sent.length, 1);
      assert.notEqual(sent[0], sha256);
      assert.equal(await active(page), 6);

      const confirm = page.getByRole("alertdialog");
      await page.getByRole("button", { name: "Discard changes" }).click();
      await edit(page, 503);
      await confirm.getByRole("button", { name: "Discard changes" }).click();
      await confirm.waitFor({ state: "hidden" });
      assert.equal((await (await page.request.get(`${base}/v1/draft`)).json()).changes.length, 5);
      assert.deepEqual(problems, []);
    } finally {
      await page.request.get(`${base}/look/reset`);
      await close();
    }
  });

  test("an import names the draft it replaces, and keeps the document when that one changed", async () => {
    const { page, close } = await open("draft");
    const { sha256 } = await (await page.request.get(`${base}/v1/draft`)).json();
    const sent: (string | null)[] = [];
    await page.route("**/v1/draft/import*", (route) => {
      sent.push(new URL(route.request().url()).searchParams.get("draft_sha256"));
      const info = { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "DRAFT_CHANGED", domain: "quay.luminyra.dev" };
      return route.fulfill({ status: 409, json: { status: 409, detail: "changed", details: [info] } });
    });
    const dialog = page.getByRole("dialog");
    const text = dialog.getByRole("textbox", { name: "Import a TOML document" });
    await page.getByRole("button", { name: "Import TOML" }).click();
    await text.fill("# mine");
    await dialog.getByRole("button", { name: "Replace the draft" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.getByText(/The draft changed since you reviewed it/).waitFor();
    assert.deepEqual(sent, [sha256]);
    await page.getByRole("button", { name: "Import TOML" }).click();
    assert.equal(await text.inputValue(), "# mine");
    await close();
  });

  test("a rollback waits for its changes, stops when another revision is active, and says which keys stay out", async () => {
    const { page, close } = await open("revisions/5");
    try {
      const dialog = page.getByRole("dialog", { name: "Roll back to revision 5" });
      const trigger = page.getByRole("dialog", { name: "Revision 5", exact: true }).getByRole("button", { name: "Roll back" });
      const go = dialog.getByRole("button", { name: "Roll back" });
      const force = dialog.getByRole("checkbox", { name: "Discard the draft's changes" });
      const diff = "**/v1/revisions/5/diff?against=*";
      await page.route(diff, (route) => route.fulfill({ status: 500, json: { status: 500, code: "INTERNAL" } }));
      await trigger.click();
      await dialog.getByText(/Something went wrong in the control plane/).waitFor();
      assert.equal(await go.count(), 0);
      await dialog.getByRole("button", { name: "Close" }).first().click();
      await page.unroute(diff);

      await trigger.click();
      await force.check();
      assert.ok((await page.request.post(`${base}/v1/revisions`, { data: { message: "Meanwhile" } })).ok());
      await go.click();
      await dialog.waitFor({ state: "hidden" });
      await page.getByText(/Another revision was published since/).waitFor();
      assert.equal(await active(page), 7);

      await page.route("**/v1/revisions/5/rollback?*", async (route) => {
        assert.equal(new URL(route.request().url()).searchParams.get("active"), "7");
        const response = await route.fetch();
        return route.fulfill({ response, json: { ...(await response.json()), kept_out: [{ provider: "service-keys", type: "api_key", id: "leaked", subject: "ci" }] } });
      });
      await page.waitForResponse((r) => r.url().endsWith("/v1/overview"));
      await trigger.click();
      await go.click();
      await page.getByRole("heading", { name: "Revision 8" }).waitFor();
      await page.getByText("1 key was not brought back as it was").waitFor();
      await page.getByText("service-keys/leaked").waitFor();
    } finally {
      await page.request.get(`${base}/look/reset`);
      await close();
    }
  });

  test("the differences name characters that do not show", async () => {
    const { page, close } = await open("draft");
    await page.route("**/v1/draft", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      return route.fulfill({ response, json: { ...json, diff: json.diff.replace("weir-next", "weir\u202e-next\u200b") } });
    });
    await page.reload();
    await page.getByText("The differences hold 2 characters that do not show").waitFor();
    const table = page.getByRole("table", { name: "Differences between the two documents" });
    assert.deepEqual(await table.locator("[data-hidden]").allTextContents(), ["U+202E", "U+200B"]);
    assert.doesNotMatch((await table.textContent())!, /[\u202e\u200b]/);
    await close();
  });

  test("a row that lacks its cluster is pointed out, and nothing is typed while a save is on its way", async () => {
    const { page, close } = await open("routes/weir-models");
    try {
      await page.getByRole("button", { name: "Add a share" }).click();
      const weight = page.getByRole("textbox", { name: "Weight" });
      await weight.last().fill("5");
      const puts: { spec: { split: object[]; plugins: { rate_limit?: object } } }[] = [];
      let release = () => {};
      await page.route("**/v1/resources/route/weir-models", async (route) => {
        if (route.request().method() !== "PUT") return route.continue();
        puts.push(route.request().postDataJSON());
        await new Promise<void>((resolve) => (release = resolve));
        return route.continue();
      });
      const save = page.getByRole("button", { name: "Save to draft" });
      await save.click();
      await page.getByText("Required.").waitFor();
      assert.equal(puts.length, 0);
      await page.getByRole("button", { name: "Remove", exact: true }).last().click();
      const perIP = page.getByRole("group", { name: "Per client IP" });
      await perIP.getByLabel("Rate").fill("100");
      const per = perIP.getByLabel("Per", { exact: true });
      await per.fill("1m");
      await save.click();
      await page.waitForFunction(() => document.querySelector("form")?.inert);
      await per.evaluate((e) => e.focus());
      await page.keyboard.type("9");
      release();
      await page.waitForFunction(() => !document.querySelector("form")?.inert);
      assert.equal(puts[0].spec.split.length, 2);
      assert.deepEqual((puts[0].spec.plugins.rate_limit as { per_ip: object }).per_ip, { rate: 100, per: "1m" });
      assert.equal(await per.inputValue(), "1m");
    } finally {
      await page.request.get(`${base}/look/reset`);
      await close();
    }
  });

  // This one changes the draft, and puts it back.
  test("a cluster is deleted from its row, once confirmed, and can be restored there", async () => {
    const { page, problems, close } = await open("clusters");
    const row = page.getByRole("row", { name: /quay-control/ });
    await row.getByText("1 route", { exact: true }).waitFor();
    const remove = async () => {
      await page.getByRole("button", { name: "Actions for quay-control" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByRole("alertdialog").getByText("quay-control").first().waitFor();
    };
    await remove();
    assert.deepEqual(await audit(page), []);
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    assert.equal(await row.getByRole("button", { name: "Restore" }).count(), 0, "nothing goes unconfirmed");
    await remove();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await row.getByRole("button", { name: "Restore" }).waitFor();
    await page.request.get(`${base}/look/reset`);
    assert.deepEqual(problems, []);
    await close();
  });

  test("the audit log is narrowed by its filters, which stay in the address", async () => {
    const { page, problems, close } = await open("audit?kind=route");
    const rows = page.locator("tbody tr");
    const shown = (n: number) => page.waitForFunction((n) => document.querySelectorAll("tbody tr").length === n, n);
    await shown(3);
    await page.getByRole("textbox", { name: "Who" }).fill("aki");
    await shown(2);
    await page.getByRole("combobox", { name: "Action" }).click();
    await page.getByRole("option", { name: "Deleted" }).click();
    await shown(1);
    assert.match(await rows.first().innerText(), /weir-legacy/);
    assert.deepEqual(Object.fromEntries(new URLSearchParams(page.url().split("?")[1])), { actor: "aki", action: "delete", kind: "route" });
    await page.reload();
    await shown(1);
    await page.getByRole("textbox", { name: "Name" }).fill("nothing");
    await page.getByText("No matches").waitFor();
    await page.getByRole("button", { name: "Clear" }).click();
    await shown(8);
    await rows.filter({ hasText: "Client policy" }).getByRole("link", { name: "apps" }).click();
    await page.waitForURL("**/client_policies/apps");
    await page.getByLabel("Platform name").waitFor();
    // A day asks for its first moment and for that of the day after.
    const [asked] = await Promise.all([page.waitForRequest((r) => r.url().includes("/v1/audit") && r.url().includes("from=")), page.goto(`${base}/#/audit?from=2026-03-01&to=2026-03-01`)]);
    const q = new URL(asked.url()).searchParams;
    assert.equal(Date.parse(q.get("to")!) - Date.parse(q.get("from")!), 86_400_000);
    assert.deepEqual(problems, []);
    await close();
  });

  test("a gateway that is behind is a warning, and no alarm", async () => {
    const { page, close } = await open("gateways");
    const color = (of: string) => page.locator(of).first().evaluate((e) => getComputedStyle(e).color);
    await page.getByRole("table").getByText("Behind").waitFor();
    assert.equal(await page.locator("main .text-2xl, main [class*=text-\\[1\\.375rem\\]]").filter({ hasText: /^1$/ }).locator(".text-warning").count(), 1);
    assert.notEqual(await color(".text-warning"), await color("h1"));
    await close();
  });

  test("somebody without a role is told which ones count", async () => {
    const { page, close } = await open("", {}, "denied");
    await page.getByText("quay.viewer").first().waitFor();
    await close();
  });

  test("a failure says why in the console's language", async () => {
    for (const [locale, words] of [["zh-CN", "控制平面出错了，原因在它的日志里。"], ["en-US", "Something went wrong in the control plane. Its log says what."]] as const) {
      const { page, close } = await open("draft", { locale }, "error");
      await page.getByText(words).first().waitFor();
      await close();
    }
  });

  test("no connection is said in the console's language, not the browser's", async () => {
    for (const [locale, words] of [["zh-CN", "连不上服务器。请检查网络，并确认控制平面正在运行，然后重试。"], ["en-US", "The server cannot be reached. Check your network and that the control plane is running, then try again."]] as const) {
      for (const path of ["**/v1/draft", "**/config.json"]) {
        const { page, close } = await open("overview", { locale });
        await page.route(path, (route) => route.abort("internetdisconnected"));
        await page.goto(`${base}/#/draft`);
        await page.reload();
        await page.getByText(words).first().waitFor();
        assert.equal(await page.getByText("Failed to fetch").count(), 0, path);
        await close();
      }
    }
  });

  test("the flow of routes cuts no name on a small laptop", async () => {
    const { page, close } = await open("routes");
    for (const width of [1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await node(page, /^auth\.harbor\.example\.com/).waitFor();
      // The columns settle once what stands beside the names is measured.
      await page.waitForTimeout(200);
      const cut = await page.locator("[data-tone] > span > span:first-child").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight).map((e) => e.textContent));
      assert.deepEqual(cut, [], `${width}`);
    }
    await close();
  });

  test("the flow of routes goes by the arrows, and a node gives the focus back", async () => {
    const { page, close } = await open("routes");
    await node(page, /^auth\.harbor\.example\.com/).focus();
    await page.keyboard.press("ArrowRight");
    const at = await page.evaluate(() => document.activeElement?.textContent ?? "");
    assert.match(at, /Routes/);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    assert.deepEqual(await audit(page), []);
    await page.keyboard.press("Escape");
    await page.waitForFunction((was) => document.activeElement?.textContent === was, at);
    await close();
  });
});
