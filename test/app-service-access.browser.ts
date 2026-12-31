import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const address = "apps/01a2a202-8d65-7045-88f4-0e773daed076";
const otherAccessPaths = new Set(["/api/till/v1/me", "/api/mast/v1/me", ...["bell", "murmur", "lark"].map((s) => "/api/" + s + "/v1/admin/operator")]);

test("app setup keeps a service while access is unknown and retries only its failed read", async (t) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  t.after(() => release());
  let access = false, list = false;
  let probes = 0, lists = 0, otherProbes = 0, writes = 0;
  const page = await openDeck(t, address, async (p) => {
    p.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (otherAccessPaths.has(path)) otherProbes++;
      if (path.startsWith("/api/crate/") && request.method() !== "GET") writes++;
    });
    await p.route("**/api/crate/v1/admin/operator", async (r) => {
      probes++;
      await pending;
      if (access) await r.fulfill({ json: { settings: true } });
      else await r.fulfill({ status: 503 });
    });
    await p.route("**/api/crate/v1/admin/apps", (r) => {
      lists++;
      return list ? r.fulfill({ json: { apps: [] } }) : r.fulfill({ status: 502 });
    });
  });
  const setup = page.getByRole("region", { name: "Service setup" });
  const files = setup.getByRole("listitem").filter({ has: page.getByText("crate", { exact: true }) });
  const total = setup.getByRole("button", { name: "All services 6" });
  await files.waitFor();
  await total.waitFor();
  assert.equal(lists, 0);
  assert.equal(await files.getByRole("button").count(), 0);

  release();
  await files.getByText(/503/).waitFor();
  await total.waitFor();
  const retry = files.getByRole("button", { name: /Retry/ });
  await retry.waitFor();
  assert.equal(lists, 0);
  const initialProbes = probes, initialOthers = otherProbes;
  assert.equal(initialOthers, 5);

  access = true;
  await retry.click();
  await files.getByText(/502/).waitFor();
  assert.equal(probes, initialProbes + 1);
  assert.equal(await files.getByRole("button", { name: /Set up/ }).count(), 0);
  const failedLists = lists;

  list = true;
  await retry.click();
  await files.getByRole("button", { name: "Set up Files" }).waitFor();
  await total.waitFor();
  assert.equal(lists, failedLists + 1);
  assert.equal(probes, initialProbes + 1);
  assert.equal(otherProbes, initialOthers);

  // A later failed access check must also hide actions backed by cached success.
  access = false;
  await page.clock.setFixedTime(new Date(Date.now() + 6 * 60_000));
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await files.getByText(/503/).waitFor();
  await retry.waitFor();
  await total.waitFor();
  assert.equal(await files.getByRole("button", { name: "Set up Files" }).count(), 0);
  assert.equal(writes, 0);
});

test("a service denying access is absent from app setup and receives no app requests", async (t) => {
  let lists = 0;
  const page = await openDeck(t, address, async (p) => {
    await p.route("**/api/crate/v1/admin/operator", (r) => r.fulfill({ status: 403 }));
    p.on("request", (r) => { if (new URL(r.url()).pathname.startsWith("/api/crate/v1/admin/apps")) lists++; });
  });
  const setup = page.getByRole("region", { name: "Service setup" });
  await setup.getByRole("button", { name: "All services 5" }).waitFor();
  assert.equal(await setup.getByText("crate", { exact: true }).count(), 0);
  assert.equal(lists, 0);
});

test("an app whose services cannot be read is not called healthy", async (t) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  t.after(() => release());
  const page = await openDeck(t, address, async (p) => {
    await p.route("**/config.json", async (route) => {
      const response = await route.fetch();
      const config = await response.json();
      const { ward, crate } = config.services;
      await route.fulfill({ response, json: { ...config, services: { ward, crate } } });
    });
    await p.route("**/api/crate/v1/admin/apps", async (r) => {
      await pending;
      await r.fulfill({ status: 502 });
    });
  });
  page.setDefaultTimeout(10000);
  await page.getByRole("heading", { name: "Checking services…" }).waitFor();
  release();
  await page.getByRole("heading", { name: "App needs attention" }).waitFor();
  await page.getByText("0 set up · 0 to set up · 1 with issues").waitFor();
});
