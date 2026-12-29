import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import type { Page } from "playwright";

import { openDeck } from "./integration.ts";

const at = "2026-01-01T00:00:00Z";
const node = { online: true, version: "dev", revision: 1, seen_at: at, requests: 19, draining: false, applied_drain: false };
const limits = { rate: 4, burst: 3, max_sessions: 200 };
const services = [{ id: 16, name: "chat", subject: "im.chat", timeout_ms: 0 }];
const device = { user: "app1:user1", device: "phone", connection: "conn-id", transport: "ws", platform: "ios" };
const pier = "/api/pier/v1/admin/";
const weir = "/api/weir/weir/v1/admin/gateways";
const button = (page: Page, name: string) => page.getByRole("main").getByRole("button", { name, exact: true });
async function confirm(page: Page, name: string, success = true) {
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name, exact: true }).click();
  if (success) await dialog.waitFor({ state: "hidden" });
}

async function openPier(t: TestContext, write: boolean) {
  const reads: string[] = [], writes: [string, unknown][] = [];
  const releases = [{ revision: 2, at, actor: "operator", services, limits }, { revision: 1, at, actor: "operator", services: [], limits }];
  let draining = false, connected = true;
  const page = await openDeck(t, "pier", async p => {
    await p.route("**" + pier + "**", async route => {
      const req = route.request(), url = new URL(req.url());
      const path = url.pathname.slice(pier.length);
      if (req.method() === "GET") {
        reads.push(path + url.search);
        if (path === "status") return route.fulfill({ json: { ...await (await route.fetch()).json(), control: true, can_write: write } });
        if (path === "cluster") return route.fulfill({ json: {
          nodes: [{ ...node, draining, node: "edge+1", connections: 1, pending: 0, ready: true, error: "" }], releases,
        } });
        if (path === "audit") return route.fulfill({ json: { events: [{ at, actor: "operator", action: "publish", revision: 1, result: "ok" }] } });
        if (path === "devices") return route.fulfill({ json: { total: +connected, devices: connected ? [device] : [] } });
      }
      const body = req.postDataJSON();
      writes.push([path, body]);
      if (path === "drain") draining = body.draining;
      if (path === "kick") connected = false;
      if (path === "publish") {
        releases.unshift({ revision: 3, at, actor: "operator", services: body.services, limits: body.limits });
        return route.fulfill({ json: { revision: 3 } });
      }
      if (path === "rollback") return route.fulfill({ status: 409, json: { error: "stale" } });
      return route.fulfill({ json: { ok: true } });
    });
  });
  page.setDefaultTimeout(7500);
  await page.getByText("edge+1", { exact: true }).waitFor();
  return { page, reads, writes };
}

test("Pier viewer only reads cluster and status, including on mobile", async t => {
  const { page, reads, writes } = await openPier(t, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("im.chat", { exact: true }).waitFor();
  for (const name of ["Edit configuration", "Drain", "Devices", "Roll back"]) assert.equal(await button(page, name).count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(reads.every(path => path === "status" || path === "cluster"));
  assert.deepEqual(writes, []);
});

test("Pier operator drains, disconnects an exact connection and reviews changes against a fixed revision", async t => {
  const { page, reads, writes } = await openPier(t, true);
  await page.getByRole("region", { name: "Operation audit" }).waitFor();
  await button(page, "Drain").click();
  await confirm(page, "Drain");
  await page.getByText("Drain pending", { exact: true }).waitFor();
  await button(page, "Devices").click();
  await page.getByText(device.user, { exact: true }).waitFor();
  await button(page, "Disconnect").click();
  await confirm(page, "Disconnect");
  await page.getByText("No devices on this page.").waitFor();
  assert.ok(reads.includes("devices?node=edge%2B1&offset=0"));
  await button(page, "Edit configuration").click();
  await page.getByLabel("Rate per second", { exact: true }).fill("12");
  await button(page, "Review changes").click();
  await page.getByRole("alertdialog").locator("ins", { hasText: "12" }).waitFor();
  await confirm(page, "Publish");
  await page.getByRole("region", { name: "Routes and limits #3" }).waitFor();
  await button(page, "Roll back").last().click();
  await confirm(page, "Roll back", false);
  await page.getByRole("alertdialog").getByText(/revision or connection changed/).waitFor();
  assert.deepEqual(writes, [
    ["drain", { node: "edge+1", draining: true }],
    ["kick", { node: "edge+1", user: "app1:user1", device: "phone", connection: "conn-id" }],
    ["publish", { base: 2, limits: { ...limits, rate: 12 }, services }],
    ["rollback", { base: 3, revision: 1 }],
  ]);
});

test("Weir publishes only the reviewed draft, manages independent nodes and handles stale rollbacks", async t => {
  const writes: [string, unknown][] = [];
  let revision = 2, draining = false;
  const page = await openDeck(t, "weir/gateways", async p => {
    await p.route("**" + weir + "**", route => {
      const req = route.request();
      if (req.method() === "GET") return route.fulfill({ json: {
        mode: "serve", revision, draft: "draft-" + revision,
        changes: { routes: revision === 2 ? ["route-a"] : [], providers: [] },
        releases: [revision, 1].map(v => ({ revision: v, source: 0, created_at: at, routes: 1, providers: 2 })),
        nodes: [{ ...node, id: "relay1", draining, inflight: 2, error: false }],
      } });
      const path = new URL(req.url()).pathname.slice(weir.length + 1);
      const body = req.postDataJSON();
      writes.push([path, body]);
      if (path === "publish") revision++;
      if (path === "drain") draining = body.draining;
      if (path === "rollback") return route.fulfill({ status: 409, json: { title: "stale" } });
      return route.fulfill({ json: { ok: true } });
    });
  });
  page.setDefaultTimeout(7500);
  const main = page.getByRole("main");
  await main.getByText(/combined server applies edits immediately/).waitFor();
  await main.getByRole("link", { name: "Audit log" }).first().waitFor();
  await button(page, "Drain").click();
  await confirm(page, "Drain");
  await main.getByText("Drain pending", { exact: true }).waitFor();
  await button(page, "Resume").click();
  await confirm(page, "Resume");
  await button(page, "Review and publish").click();
  await page.getByRole("alertdialog").getByText("route-a", { exact: true }).waitFor();
  await confirm(page, "Publish");
  await main.getByText("No routes or providers have changed.").waitFor();
  assert.ok(await button(page, "Review and publish").isDisabled());
  await button(page, "Roll back").click();
  await confirm(page, "Roll back", false);
  await page.getByRole("alertdialog").getByText(/historical provider binding/).waitFor();
  assert.deepEqual(writes, [
    ["drain", { id: "relay1", draining: true }], ["drain", { id: "relay1", draining: false }],
    ["publish", { revision: 2, draft: "draft-2" }], ["rollback", { revision: 3, source: 1 }],
  ]);
});

test("Weir explains legacy gateway API absence without offering writes", async t => {
  const page = await openDeck(t, "weir/gateways", async p => {
    await p.route("**" + weir, route => route.fulfill({ status: 404, json: {} }));
  });
  page.setDefaultTimeout(7500);
  await page.getByText(/has no gateway management API/).waitFor();
  assert.equal(await button(page, "Review and publish").count(), 0);
});
