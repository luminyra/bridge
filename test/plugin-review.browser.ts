import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

test("Berth binds the reviewed version and requires fresh review after a conflict", async (t) => {
  const sent: string[] = [];
  const page = await openDeck(t, "berth", async (p) => {
    await p.route("**/api/berth/v1/plugins/observatory", async (route) => {
      const version = sent.length ? { version: "2.1.0", permissions: ["network"] } : { version: "2.0.1", permissions: ["storage"] };
      await route.fulfill({ json: { checksExpectedVersion: true, version } });
    });
    await p.route("**/api/berth/v1/installs", async (route) => {
      if (route.request().method() === "GET") return route.continue();
      sent.push(route.request().postDataJSON().expectedVersion);
      if (sent.length === 1) return route.fulfill({ status: 409, json: { message: "Offer changed" } });
      return route.fulfill({ json: { version: "2.1.0" } });
    });
  });
  await page.getByRole("searchbox", { name: "Search plugins" }).fill("observatory");
  await page.getByRole("button", { name: "Details" }).click();
  const dialog = page.getByRole("dialog");
  const install = dialog.getByRole("button", { name: "Personal · Install", exact: true });
  await install.click();
  await dialog.getByText("network", { exact: true }).waitFor();
  assert.equal(await install.count(), 0);
  assert.deepEqual(sent, ["2.0.1"]);
  await dialog.getByRole("button", { name: "Reviewed 2.1.0" }).click();
  await install.click();
  await dialog.waitFor({ state: "hidden" });
  await page.waitForLoadState("networkidle");
  assert.deepEqual(sent, ["2.0.1", "2.1.0"]);
});

test("Berth blocks installs on gateways that would ignore expectedVersion", async (t) => {
  const page = await openDeck(t, "berth", async (p) => {
    await p.route("**/api/berth/v1/plugins/observatory", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      delete json.checksExpectedVersion;
      await route.fulfill({ response, json });
    });
  });
  await page.getByRole("searchbox", { name: "Search plugins" }).fill("observatory");
  await page.getByRole("button", { name: "Details" }).click();
  await page.getByText(/Upgrade Berth before/).waitFor();
  assert.ok(await page.getByRole("button", { name: "Personal · Install", exact: true }).isDisabled());
});

test("Berth preserves drafts and their base revision until explicit reload", async (t) => {
  const revisions: string[] = [];
  const page = await openDeck(t, "berth/installs", async (p) => {
    await p.route("**/api/berth/v1/installs", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      if (revisions.length) Object.assign(json.installs[0], { revision: "2", options: { other: true }, agentsDefault: true });
      return route.fulfill({ response, json });
    });
    await p.route("**/api/berth/v1/installs/install-notebook", async (route) => {
      revisions.push(route.request().postDataJSON().revision);
      return route.fulfill({ status: 409, json: { message: "Revision conflict" } });
    });
  });
  await page.getByRole("button", { name: "Manage", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const options = dialog.locator('[name="options"]');
  const agents = dialog.locator('[name="agents"]');
  const save = dialog.getByRole("button", { name: "Save settings" });
  await options.fill('{"mine":true}');
  await agents.fill('{"a":true}');
  await save.click();
  await dialog.getByText(/Your draft is preserved/).waitFor();
  assert.deepEqual(revisions, ["1"]);
  assert.equal(await options.inputValue(), '{"mine":true}');
  assert.equal(await agents.inputValue(), '{"a":true}');
  assert.ok(await save.isDisabled());
  await dialog.getByText(/View server settings/).click();
  assert.match(await dialog.locator("pre").innerText(), /"other": true/);
  await dialog.getByRole("button", { name: "Discard draft and reload" }).click();
  assert.deepEqual(JSON.parse(await options.inputValue()), { other: true });
  assert.equal(await agents.inputValue(), "{}");
  assert.ok(await save.isEnabled());
  await save.click();
  await dialog.getByText(/Your draft is preserved/).waitFor();
  assert.deepEqual(revisions, ["1", "2"]);
});
