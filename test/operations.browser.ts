import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewLease } from "../look/fleet.ts";
import { openDeck } from "./integration.ts";

test("Atoll leases and their deep links stay actionable while templates fail", async (t) => {
  let calls = 0;
  const page = await openDeck(t, "atoll?lease=" + reviewLease, async (p) => {
    await p.route("**/api/atoll/v1/templates", (route) => ++calls === 1
      ? route.fulfill({ status: 503, json: { detail: "Templates unavailable" } })
      : route.continue());
  });
  const leases = page.getByRole("region", { name: "My leases" });
  await leases.getByRole("button", { name: "Extend", exact: true }).waitFor();
  assert.equal(calls, 0);
  await leases.getByRole("link", { name: "View all" }).click();
  const templates = page.getByRole("region", { name: "Available templates" });
  await templates.getByText("Templates unavailable").waitFor();
  const row = leases.getByRole("listitem").filter({ hasText: reviewLease });
  await row.getByRole("button", { name: "End", exact: true }).waitFor();
  await row.getByRole("button", { name: "Extend", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Extend", exact: true }).click();
  await page.getByText("Lease extended").first().waitFor();
  assert.equal(calls, 1);
  await templates.getByRole("button", { name: "Try again" }).click();
  await templates.getByRole("button", { name: "Create", exact: true }).first().waitFor();
});

test("Atoll templates stay available when the lease inventory fails", async (t) => {
  const page = await openDeck(t, "atoll", async (p) => {
    await p.route("**/api/atoll/v1/leases", (route) => route.fulfill({ status: 503, json: { detail: "Inventory unavailable" } }));
  });
  const leases = page.getByRole("region", { name: "My leases" });
  await leases.getByRole("alert").filter({ hasText: /503|Inventory unavailable/ }).waitFor();
  await page.getByRole("button", { name: "Create", exact: true }).first().waitFor();
  await page.unroute("**/api/atoll/v1/leases");
  await leases.getByRole("button", { name: "Try again" }).click();
  await leases.getByText(reviewLease, { exact: true }).waitFor();
});

test("Atoll reports a partial failure on the workspace card", async (t) => {
  const page = await openDeck(t, "", async (p) => {
    await p.route("**/api/atoll/v1/templates", (route) => route.fulfill({ status: 503, json: {} }));
  });
  const main = page.getByRole("main");
  await main.getByText("Could not read templates", { exact: true }).waitFor();
  await main.getByRole("button", { name: /^Alerts/ }).click();
  await main.getByText("Could not read templates", { exact: true }).waitFor();
});

test("Weir keeps cached tools visible but requires confirmed MCP status to refresh", async (t) => {
  let failure = true;
  const page = await openDeck(t, "weir/mcp", async (p) => {
    await p.route("**/api/weir/weir/v1/admin/status", (route) => failure
      ? route.fulfill({ status: 503, json: {} })
      : route.continue());
  });
  const endpoint = page.getByText(/MCP clients connect with a weir key/);
  await page.getByText(/Could not confirm the MCP gateway status/).waitFor();
  assert.equal(await endpoint.count(), 0);
  const tools = async () => {
    await page.getByRole("button", { name: "Tools and access" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("tab", { name: /^Tools/ }).click();
    await dialog.getByRole("tabpanel", { name: /^Tools/ }).getByText("search_books", { exact: true }).waitFor();
    return dialog.getByRole("button", { name: "Read now" }).isEnabled();
  };
  assert.equal(await tools(), false);
  await page.keyboard.press("Escape");
  failure = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await endpoint.waitFor();
  assert.equal(await tools(), true);
});

test("Berth checks compressed package size before reading or submitting the file", async (t) => {
  const page = await openDeck(t, "berth/reviews");
  await page.getByText("Import plugin", { exact: true }).click();
  await page.getByRole("combobox", { name: "Runtime", exact: true }).click();
  await page.getByRole("option", { name: "npm .tgz", exact: true }).click();
  const input = page.locator('input[type="file"]');
  const submit = page.getByRole("button", { name: "Submit for review", exact: true });
  const sizes: number[] = [];
  await page.route("**/api/berth/v1/console/plugins:import", (route) => {
    sizes.push(Buffer.from(route.request().postDataJSON().tarball, "base64").length);
    return route.fulfill({ json: {} });
  });
  const file = (size: number) => input.setInputFiles({ name: "plugin.tgz", mimeType: "application/gzip", buffer: Buffer.alloc(size) });
  await file(20 * 1024 ** 2 + 1);
  await submit.click();
  await page.getByText(/Package too large/).waitFor();
  assert.deepEqual(sizes, []);
  await file(3 * 1024 ** 2);
  await submit.click();
  await page.getByText("Submitted for review", { exact: true }).waitFor();
  assert.deepEqual(sizes, [3 * 1024 ** 2]);
});
