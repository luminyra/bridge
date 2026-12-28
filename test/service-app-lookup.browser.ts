import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const first = "11111111-0000-4000-8000-000000001111";
const second = "22222222-0000-4000-8000-000000002222";

for (const service of ["bell", "till", "mast", "crate", "murmur", "lark"]) {
  test(service + " setup starts with the current Ward app and submits the selected ID", async t => {
    const page = await openDeck(t, service, async p => {
      await p.addInitScript(id => localStorage.setItem("deck.app", id), first);
      await p.route("**/api/ward/v1/apps", async route => {
        const response = await route.fetch();
        const data = await response.json();
        data.apps.push(...[first, second].map((id, i) => ({ ...data.apps[0], appId: id, poolId: id, name: i ? "Regional Beta" : "Regional Alpha" })));
        await route.fulfill({ json: data });
      });
    });
    page.setDefaultTimeout(8000);
    await page.getByRole("main").getByRole("button", { name: "Set up app", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Set up app", exact: true });
    const lookup = dialog.getByRole("button", { name: "App ID", exact: true });
    await lookup.waitFor();
    assert.match(await lookup.innerText(), /Regional Alpha/);
    await lookup.click();
    const search = page.getByRole("combobox", { name: "Search by app name or ID" });
    await search.fill(shop);
    assert.equal(await page.getByRole("option").count(), 0);
    await search.fill("77617264-0000-8000-8000-636f6e736f6c");
    assert.equal(await page.getByRole("option").count(), 0);
    await search.fill("gional b");
    const option = page.getByRole("option", { name: /Regional Beta/ });
    await option.waitFor();
    assert.match(await option.innerText(), new RegExp(second));
    await search.fill("000000002222");
    await option.waitFor();
    await search.press("Enter");
    assert.match(await lookup.innerText(), /Regional Beta/);
    await page.route("**/api/" + service + "/**", route => route.request().method() === "POST" ? route.fulfill({ status: 409, json: { message: "fixture" } }) : route.continue());
    const sent = page.waitForRequest(r => r.method() === "POST" && r.url().includes("/api/" + service + "/"));
    await dialog.getByRole("button", { name: "Set up app", exact: true }).click();
    const data = (await sent).postDataJSON();
    assert.equal(data.appId ?? data.id, second);
  });
}

for (const service of ["parley", "beacon"]) {
  test(service + " shows names, icons and partial IDs from only its own allowed apps", async t => {
    const page = await openDeck(t, service);
    page.setDefaultTimeout(7000);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Choose an app", exact: true }).click();
    const find = page.getByRole("combobox", { name: "Search by app name or ID" });
    await find.fill("Harbor Logistics");
    await page.getByText("No matches.", { exact: true }).waitFor();
    await find.fill("8d43-7a49");
    const option = page.getByRole("option", { name: /山隅书店/ });
    await option.locator("[data-icon]").waitFor();
    await find.press("Enter");
    await main.getByText(service === "parley" ? "Editorial review" : "Open day", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), shop);
  });
}

test("editing a Weir link at a different issuer uses a manual ID and keeps the issuer", async t => {
  const foreign = "https://other-ward.example/issuer";
  const page = await openDeck(t, "weir/applications", async p => {
    await p.route("**/api/weir/weir/v1/admin/apps?**", async route => {
      const response = await route.fetch(), data = await response.json();
      data.apps = data.apps.map((a: { id: string }) => a.id === "app-reader" ? { ...a, ward_issuer: foreign, ward_app_id: first } : a);
      await route.fulfill({ json: data });
    });
  });
  page.setDefaultTimeout(7000);
  const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: "Reading room", exact: true }) });
  await row.getByRole("button", { name: "Edit Reading room" }).click();
  const dialog = page.getByRole("dialog");
  const id = dialog.getByLabel("ward app ID", { exact: true });
  assert.equal(await id.inputValue(), first);
  await id.fill(second);
  await page.route("**/api/weir/weir/v1/admin/apps/app-reader", r => r.fulfill({ status: 409, json: { message: "fixture" } }));
  const sent = page.waitForRequest(r => r.method() === "PATCH" && r.url().endsWith("/apps/app-reader"));
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  const body = (await sent).postDataJSON();
  assert.equal(body.ward_app_id, second);
  assert.equal(body.ward_issuer, foreign);
});

test("a refused Beacon app offers only the IDs in the unscoped operator reply", async t => {
  const denied = "01a2a202-8d60-7a76-a67e-cdc8c056fd12";
  const reads: URL[] = [];
  const page = await openDeck(t, "beacon", async p => {
    await p.addInitScript(id => localStorage.setItem("deck.app", id), denied);
    p.on("request", r => { if (r.url().includes("/api/beacon")) reads.push(new URL(r.url())); });
    await p.route("**/api/beacon/v1/admin/operator**", async route => {
      const app = new URL(route.request().url()).searchParams.get("app_id");
      if (app === denied) return route.fulfill({ status: 403, json: { message: "refused" } });
      const response = await route.fetch();
      return route.fulfill({json: { ...await response.json(), apps: [shop] }});
    });
  });
  const main = page.getByRole("main");
  await main.getByText("Unavailable for this app. Choose another app.").waitFor();
  await main.getByRole("button", { name: "Choose an app", exact: true }).click();
  const option = page.getByRole("option");
  await option.filter({ hasText: "山隅书店" }).waitFor();
  assert.equal(await option.count(), 1);
  await option.click();
  await main.getByText("Open day", { exact: true }).waitFor();
  assert.equal(reads.some(u => u.pathname.endsWith("/summary") && u.searchParams.get("app_id") === denied), false);
});
