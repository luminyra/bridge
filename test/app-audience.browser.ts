import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";
import { names } from "../src/places.ts";

const ward = "77617264-0000-8000-8000-636f6e736f6c";
const lab = "01a2a202-8d65-7045-88f4-0e773daed076";
const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("internal apps open service consoles and keep the current business app", async (t) => {
  const page = await openDeck(t, "apps", async p => { await p.addInitScript(id => localStorage.setItem("deck.app", id), shop); });
  const main = page.getByRole("main"), dialog = page.getByRole("dialog");
  const appLink = (id: string) => main.locator('a[href$="#/apps/' + id + '"]');
  const service = (name: string) => main.locator('a[href$="#/' + name + '"]');
  const base = page.url().split("#")[0];
  await appLink(shop).waitFor();
  assert.equal(await service("fleet").count(), 0);
  await page.getByRole("button", { name: /Pick another/ }).click();
  await dialog.getByRole("button", { name: "Internal apps", exact: true }).click();
  await dialog.locator('[data-value="service fleet"]').waitFor();
  assert.equal(await dialog.getByRole("option", { name: "山隅书店", exact: true }).count(), 0);
  await page.keyboard.press("Escape");
  for (const name of names) { await service(name).waitFor(); assert.equal(await service(name).count(), 1, name); }
  await appLink(lab).waitFor();
  assert.equal(await appLink(ward).count(), 0, "the Ward login registration is managed inside Ward");
  assert.equal(await appLink(shop).count(), 0);
  const search = main.getByRole("searchbox");
  await search.fill("IAM"); await service("ward").waitFor();
  assert.equal(await service("fleet").count(), 0);
  await search.fill("fleet"); await service("fleet").click();
  await page.waitForURL(u => u.hash.startsWith("#/fleet"));
  assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), shop);
  await page.goto(base + "#/apps");
  await page.getByRole("button", { name: /Pick another/ }).click();
  await dialog.getByRole("combobox").fill("BEACON");
  await dialog.locator('[data-value="service beacon"]').waitFor();
  await dialog.getByRole("combobox").press("Enter");
  await page.waitForURL(u => u.hash.startsWith("#/beacon"));
  assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), shop);
  await page.goto(base + "#/apps");
  await page.keyboard.press("ControlOrMeta+k");
  await dialog.getByRole("combobox").fill("ward");
  await dialog.locator('[data-value="host service ward"]:visible').waitFor();
  assert.equal(await dialog.locator('[data-value="host app ' + ward + '"]').count(), 0);
  await page.keyboard.press("Escape");
  await page.goto(base + "#/ward/apps");
  await main.getByRole("link", { name: "ward", exact: true }).waitFor();
  await main.getByRole("button", { name: "External apps", exact: true }).click();
  await main.getByRole("link", { name: "Fieldnotes", exact: true }).waitFor();
  await page.goto(base + "#/apps/" + ward);
  await main.getByRole("heading", { name: "ward", exact: true }).waitFor();
  await main.getByText("Internal app", { exact: true }).waitFor();
});

test("the launcher remains available without Ward and omits disabled and refused services", async (t) => {
  const page = await openDeck(t, "services", async p => {
    await p.route("**/config.json", async route => {
      const res = await route.fetch(), config = await res.json();
      const { fleet, tug } = config.services;
      await route.fulfill({ response: res, json: { ...config, services: { fleet, tug } } });
    });
    await p.route("**/api/tug/api/tug", r => r.fulfill({ status: 403, json: {} }));
  });
  await page.getByRole("navigation").getByRole("link", { name: "Apps", exact: true }).click();
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Internal apps" }).click();
  await page.waitForLoadState("networkidle");
  assert.equal(await main.locator('a[href$="#/tug"], a[href$="#/ward"]').count(), 0);
  await main.locator('a[href$="#/fleet"]').click();
  await page.waitForURL(u => u.hash.startsWith("#/fleet"));
});
