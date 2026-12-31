import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";

import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const pick = (p: Page) => p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);

test("a page that cannot be read is asked for once, and again only by hand", async (t) => {
  let next = 0;
  let works = false;
  const page = await openDeck(t, "till/payments", async (p) => {
    await pick(p);
    await p.route((url) => url.pathname.startsWith("/api/till/") && url.pathname.endsWith("/payments"), async (route) => {
      const url = new URL(route.request().url());
      if (!url.searchParams.get("page_token")) {
        const res = await route.fetch();
        return route.fulfill({ response: res, json: { ...(await res.json()), next_page_token: "more" } });
      }
      next++;
      if (!works) return route.fulfill({ status: 429, json: { detail: "Too many requests" } });
      url.searchParams.delete("page_token");
      const res = await route.fetch({ url: url.href });
      return route.fulfill({ response: res, json: { ...(await res.json()), next_page_token: "" } });
    });
  });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Next page" }).click();
  const again = main.getByRole("button", { name: "Try again" });
  await again.waitFor();
  await page.waitForTimeout(500);
  assert.equal(next, 1);
  works = true;
  await again.click();
  await main.getByText("Page 2 of 2").waitFor();
  assert.equal(next, 2);
});

const mastApp = "01a2a202-8d5f-7be0-8d1c-5f0e9a7b3c21";
// None of these consoles reads again what an error of theirs is about.
for (const [route, list, param, next] of [
  ["coffer/audit", /^\/api\/coffer\/.*\/audit$/, "cursor", "next"],
  [`mast/${mastApp}/prod/audit`, /^\/api\/mast\/.*\/audit$/, "pageToken", "nextPageToken"],
  [`ward/apps/${shop}/users`, /^\/api\/ward\/.*\/users$/, "pageToken", "nextPageToken"],
] as const)
  test(`the list of ${route.split("/")[0]} has its own way to ask again when an error offers none`, async (t) => {
    let asked = 0;
    const page = await openDeck(t, route, async (p) => {
      await pick(p);
      await p.route((url) => list.test(url.pathname), async (r) => {
        if (new URL(r.request().url()).searchParams.get(param)) {
          asked++;
          return r.fulfill({ status: 429, json: { detail: "Too many requests" } });
        }
        const res = await r.fetch();
        return r.fulfill({ response: res, json: { ...(await res.json()), [next]: "more" } });
      });
    });
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Next page" }).click();
    await main.getByRole("button", { name: "Try again" }).click();
    await main.getByRole("button", { name: "Try again" }).waitFor();
    await page.waitForTimeout(300);
    assert.equal(asked, 2);
  });

test("the last page is left when its rows are gone", async (t) => {
  let gone = false;
  const page = await openDeck(t, "till/payments", async (p) => {
    await pick(p);
    await p.route((url) => url.pathname.startsWith("/api/till/") && url.pathname.endsWith("/payments"), async (route) => {
      const url = new URL(route.request().url());
      const second = !!url.searchParams.get("page_token");
      url.searchParams.delete("page_token");
      const res = await route.fetch({ url: url.href });
      return route.fulfill({ response: res, json: { ...(await res.json()), next_page_token: second || gone ? "" : "more" } });
    });
  });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Next page" }).click();
  await main.getByText("Page 2 of 2").waitFor();
  gone = true;
  await page.waitForTimeout(10_500); // until what was read counts as stale
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await main.getByText("Page 2 of 2").waitFor({ state: "detached" });
  await main.getByRole("table").getByRole("row").nth(1).waitFor();
});

test("a form waits for its answer, and what fails offline is not sent later", async (t) => {
  const sent: string[] = [];
  let reply = () => {};
  let offline = false;
  const page = await openDeck(t, "ward/apps", async (p) => {
    await p.route("**/api/ward/v1/apps", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      if (offline) return route.abort("internetdisconnected");
      sent.push(route.request().postDataJSON().name);
      await new Promise<void>((resolve) => { reply = resolve; });
      return route.fulfill({ status: 409, json: { detail: "Name taken" } });
    });
  });
  await page.getByRole("button", { name: "Create app" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Name", { exact: true }).fill("Shelf");
  // A press outside does not lose what was typed.
  await page.mouse.click(5, 450);
  await page.waitForTimeout(300);
  assert.equal(await form.getByLabel("Name", { exact: true }).inputValue(), "Shelf");
  await form.getByRole("button", { name: "Create", exact: true }).click();
  await form.locator("button:disabled", { hasText: "Cancel" }).waitFor();
  await page.keyboard.press("Escape");
  reply();
  await form.getByText("Name taken").waitFor();

  offline = true;
  await page.context().setOffline(true);
  await form.getByRole("button", { name: "Create", exact: true }).click();
  await form.getByText("Name taken").waitFor({ state: "detached" });
  await form.getByRole("alert").waitFor();
  offline = false;
  await page.context().setOffline(false);
  await page.waitForTimeout(500);
  assert.deepEqual(sent, ["Shelf"]);

  // What went wrong is not said again when the dialog opens again.
  await form.getByRole("button", { name: "Cancel" }).click();
  await form.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Create app" }).click();
  await form.waitFor();
  assert.equal(await form.getByRole("alert").count(), 0);
});

test("an app that joins other users leaves their sign-up policy alone", async (t) => {
  const closed: unknown[] = [];
  const page = await openDeck(t, "ward/apps", async (p) => {
    await p.route("**/api/ward/v1/apps", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const res = await route.fetch();
      return route.fulfill({ response: res, json: { ...(await res.json()), admission: "open" } });
    });
    p.on("request", (r) => { if (r.url().endsWith(":setSignUp")) closed.push(r.postDataJSON()); });
  });
  const create = async (name: string, share: boolean) => {
    await page.getByRole("button", { name: "Create app" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Name", { exact: true }).fill(name);
    if (share) {
      await form.getByRole("radio", { name: "Share accounts with existing apps" }).check();
      await form.getByRole("combobox", { name: "Choose an account group" }).click();
      await page.getByRole("option", { name: /Fieldnotes/ }).click();
    }
    await form.getByRole("button", { name: "Create", exact: true }).click();
    await page.getByRole("heading", { name: "Sign-in", exact: true }).waitFor();
  };
  await create("Joined", true);
  assert.deepEqual(closed, []);
  await page.goto(page.url().replace(/#.*/, "#/ward/apps"));
  await create("Alone", false);
  assert.deepEqual(closed, [{ identifiers: [], admission: "closed" }]);
});
