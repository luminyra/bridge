import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

for (const [action, service] of [["Set up for an app · Payments", "till"], ["Configure app access · Models", "weir"]]) {
  test("a service card searches business apps and previews setup for " + service + " without writing", async t => {
    const writes: string[] = [];
    const page = await openDeck(t, "apps", async p => { p.on("request", r => { if (r.method() !== "GET" && r.url().includes("/api/")) writes.push(r.url()); }); });
    page.setDefaultTimeout(10000);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Internal apps", exact: true }).click();
    const button = main.getByRole("button", { name: action, exact: true });
    await button.focus();
    await page.keyboard.press("Enter");
    const search = page.getByRole("combobox", { name: "Search by app name or ID" });
    await search.fill("内部实验台");
    await page.getByText("No matches.", { exact: true }).waitFor();
    await search.press("Escape");
    assert.equal(new URL(page.url()).hash, "#/apps");
    await button.click();
    await search.fill("8d43");
    const option = page.getByRole("option", { name: /山隅书店/ });
    await option.locator("[data-icon]").waitFor();
    await search.press("Enter");
    await page.waitForURL(u => u.hash.startsWith("#/apps/" + shop));
    assert.equal(new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("setup"), service);
    assert.deepEqual(writes, []);
  });
}

test("setup shortcuts require management permission and only appear on the internal apps page", async t => {
  const page = await openDeck(t, "apps", async p => {
    await p.route("**/api/till/v1/admin/apps**", r => r.fulfill({ status: 403, json: { message: "forbidden" } }));
    await p.route("**/api/weir/weir/v1/me", async r => {
      const data = await (await r.fetch()).json();
      await r.fulfill({ json: { ...data, member: { ...data.member, role: "viewer" } } });
    });
  });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Internal apps", exact: true }).click();
  await main.getByRole("button", { name: "Set up for an app · Notices", exact: true }).waitFor();
  assert.equal(await main.getByRole("button", { name: /Set up for an app · Payments|Configure app access · Models/ }).count(), 0);
  await main.getByRole("link", { name: /Payments till/ }).waitFor();
  await page.goto(page.url().split("#")[0] + "#/services");
  await main.getByRole("heading", {name:"Service directory",exact:true}).waitFor();
  await main.getByRole("link", { name: /Payments till/ }).waitFor();
  assert.equal(await main.getByRole("button", { name: /Set up for an app|Configure app access/ }).count(), 0);
});
