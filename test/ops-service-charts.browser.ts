import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

test("Atoll counts only filtered leases and Isle compares cumulative block bytes", async t => {
  const page = await openDeck(t, "atoll");
  const main = page.getByRole("main"), chart = main.getByRole("list", { name: "Lease state distribution" });
  await chart.getByText("Running").waitFor();
  await main.getByRole("searchbox", { name: "Find a template or lease ID" }).fill("go");
  assert.equal(await chart.getByRole("listitem").count(), 1);
  await chart.getByText("1", { exact: true }).waitFor();
  await main.getByRole("link", { name: "Metrics" }).click();
  const io = main.getByRole("region", { name: "Block I/O" });
  await io.getByText("33.0 MiB", { exact: false }).waitFor();
  await io.getByText("7.0 MiB", { exact: false }).waitFor();
  await page.route("**/api/isle/v1/leases/*/stats", async route => {
    const data = await (await route.fetch()).json();
    return route.fulfill({ json: { ...data, readBytes: 0, writeBytes: 0 } });
  });
  await page.reload();
  await io.getByText("No block I/O recorded yet.").waitFor();
});

test("Crew counts mutually exclusive executor states and Tide filters retained transitions", async t => {
  const page = await openDeck(t, "crew", async p => {
    await p.route("**/api/crew/api/crew", async route => {
      const data = await (await route.fetch()).json();
      data.executors.push({ id: "draining", online: true, draining: true, generation: 1 });
      data.executors[1].draining = true;
      return route.fulfill({ json: data });
    });
  });
  const main = page.getByRole("main"), chart = main.getByRole("list", { name: "Executor session distribution" });
  for (const name of ["Online, not draining", "Draining", "Offline"])
    await chart.getByRole("listitem").filter({ hasText: new RegExp("^" + name) }).getByText("1", { exact: true }).waitFor();
  await page.goto(page.url().split("#")[0] + "#/tide");
  const triggers = main.getByRole("region", { name: "Transition triggers" });
  await triggers.getByRole("button", { name: /lease-expiry/ }).click();
  const rows = main.getByRole("region", { name: "Transitions", exact: true }).getByRole("listitem");
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /unknown/);
});

test("Tug opens direct dependents from its snapshot, including stopped services", async t => {
  const page = await openDeck(t, "tug");
  const main = page.getByRole("main"), graph = main.getByRole("region", { name: "Startup dependencies" });
  await graph.getByRole("button", { name: /ward/ }).click();
  const services = main.getByRole("region", { name: "Local services" });
  assert.deepEqual(await services.locator('[data-slot="disclosure-trigger"] strong').allTextContents(), ["atoll", "bell", "quay"]);
  await services.getByRole("button", {name: /Clear/i}).click();
  await services.locator('[data-slot="disclosure-trigger"]').getByText("ward", { exact: true }).waitFor();
  assert.equal(await services.locator('[data-slot="disclosure-trigger"]').count(), 4);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
