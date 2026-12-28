import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("service navigation survives an unread app catalog, explains failures and keeps the current scope", async t => {
  const page = await openDeck(t, "apps", async p => {
    await p.addInitScript(id => localStorage.setItem("deck.app", id), shop);
    await p.route("**/config.json", route => route.fulfill({ json: {
      issuer: new URL(route.request().url()).origin, client_id: "look", services: {
        till: { server: "/api/till/" }, fleet: { server: "/api/fleet/" }, beacon: { server: "/api/beacon/" },
      },
    } }));
    await p.route("**/api/till/v1/me", route => route.fulfill({ status: 503, json: { status: 503 } }));
    await p.route("**/api/beacon/v1/admin/operator", route => route.fulfill({ status: 403, json: { status: 403 } }));
  });
  page.setDefaultTimeout(8000);
  const picker = page.getByRole("dialog");
  await page.getByRole("main").getByRole("alert").filter({ hasText: /could not be read/ }).first().waitFor();
  await page.getByRole("banner").getByRole("button", { name: /Pick another/ }).click();
  await picker.getByRole("alert").filter({ hasText: /Payments/ }).waitFor();
  assert.equal(new URL((await picker.getByRole("link", { name: "Apps", exact: true }).getAttribute("href"))!, page.url()).hash, "#/apps");
  await picker.getByRole("button", { name: "Internal apps" }).click();
  await picker.locator('[data-value="service till"]').getByText(/503/).waitFor();
  assert.equal(await picker.locator('[data-value="service beacon"], [data-value="service ward"]').count(), 0);
  const search = picker.getByRole("combobox");
  await search.fill("智能体");
  await picker.locator('[data-value="service fleet"]').waitFor();
  assert.equal(await picker.getByRole("option").count(), 1);
  await search.press("Enter");
  await page.waitForURL(url => url.hash === "#/fleet");
  await page.getByRole("heading", { name: "Operations overview", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), shop);
});

test("the app switcher's service navigation honors unsaved changes", async t => {
  const path = "murmur/apps/" + shop + "/settings";
  const page = await openDeck(t, path);
  const input = page.getByLabel("Where their files must be");
  await input.fill("keep-draft/");
  page.setDefaultTimeout(8000);
  const picker = page.getByRole("dialog");
  async function goToFleet() {
    await page.getByRole("banner").getByRole("button", { name: /Pick another/ }).click();
    await picker.getByRole("button", { name: "Internal apps" }).click();
    const search = picker.getByRole("combobox");
    await search.fill("fleet");
    await picker.locator('[data-value="service fleet"]').waitFor();
    await search.press("Enter");
  }
  await goToFleet();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  assert.equal(new URL(page.url()).hash, "#/" + path);
  assert.equal(await input.inputValue(), "keep-draft/");
  await goToFleet();
  await confirm.getByRole("button", { name: "Leave" }).click();
  await page.waitForURL(url => url.hash === "#/fleet");
  assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), shop);
});

test("service choices remain available while the app catalog is loading and after it returns empty", async t => {
  let ready!: () => void;
  const pending = new Promise<void>(resolve => { ready = resolve; });
  const page = await openDeck(t, "apps", async p => {
    await p.route("**/config.json", route => route.fulfill({ json: {
      issuer: new URL(route.request().url()).origin, client_id: "look", services: {
        ward: { server: "/api/ward/" }, fleet: { server: "/api/fleet/" },
      },
    } }));
    await p.route("**/api/ward/v1/apps", async route => {
      await pending;
      await route.fulfill({ json: { apps: [] } });
    });
  });
  t.after(ready);
  page.setDefaultTimeout(8000);
  const picker = page.getByRole("dialog");
  await page.getByRole("banner").getByRole("button", { name: /Pick another/ }).click();
  await picker.getByRole("button", { name: "Internal apps" }).click();
  await picker.locator('[data-value="service fleet"]').waitFor();
  await picker.getByRole("combobox").fill("not-a-console");
  await picker.getByText("No matches.", { exact: false }).waitFor();
  ready();
  await picker.getByRole("button", { name: "External apps" }).click();
  await picker.getByText("No external apps in this directory.").waitFor();
  await picker.getByRole("button", { name: "Internal apps" }).click();
  await picker.getByRole("combobox").fill("fleet");
  await picker.getByRole("combobox").press("Enter");
  await page.waitForURL(url => url.hash === "#/fleet");
});
