import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

test("Fleet reads history only when opened, keeps agent scope, and traverses server cursors", async (t) => {
  const requests: { method: string; url: URL }[] = [];
  const p = await openDeck(t, "fleet/agents?agent=review", async (page) => {
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.pathname === "/api/fleet/api/tasks" || url.pathname === "/api/fleet/api/audit") requests.push({ method: req.method(), url });
    });
  });
  const main = p.getByRole("main");
  const link = main.getByRole("link", { name: "Task history for this agent" });
  await link.waitFor();
  assert.equal(requests.length, 0);
  await link.click();
  const tasks = main.getByRole("region", { name: "Task records" });
  await tasks.getByRole("listitem").first().waitFor();
  assert.equal(requests[0]?.url.searchParams.get("agent"), "review");
  assert.equal(await main.getByRole("combobox", { name: "Agent ID", exact: true }).inputValue(), "review");
  await main.getByRole("button", { name: "Clear", exact: true }).click();
  await main.getByRole("button", { name: "Next", exact: true }).click();
  await tasks.getByText("Page 2", { exact: true }).waitFor();
  assert.ok(requests.at(-1)?.url.searchParams.get("cursor"));
  await main.getByRole("button", { name: "Previous", exact: true }).click();
  await tasks.getByText("Page 1", { exact: true }).waitFor();
  await main.getByRole("combobox", { name: "Task status" }).click();
  await p.getByRole("option", { name: "Interrupted", exact: true }).click();
  await main.getByRole("button", { name: "Apply filters" }).click();
  await tasks.getByText("End time not recorded").first().waitFor();
  assert.equal(requests.at(-1)?.url.searchParams.get("status"), "interrupted");
  assert.equal(requests.at(-1)?.url.searchParams.has("cursor"), false);
  assert.ok(requests.every((r) => r.method === "GET" && r.url.pathname.endsWith("/tasks")));
});

test("audit distinguishes filtered results, unavailable storage, version mismatch and a retriable error", async (t) => {
  let mode = "normal";
  const p = await openDeck(t, "fleet/audit?actor=look-operator&outcome=failed", async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/fleet/api/audit?*", (route) => {
      if (mode === "normal") return route.continue();
      if (mode === "empty") return route.fulfill({ json: { storage: "file", items: [] } });
      if (mode === "invalid") return route.fulfill({ json: { unexpected: true } });
      return route.fulfill({ status: Number(mode), json: { error: "History storage unavailable" } });
    });
  });
  const main = p.getByRole("main"),
    records = main.getByRole("region", { name: "Audit records" });
  await records.getByText("Failed", { exact: true }).waitFor();
  assert.equal(await records.getByRole("listitem").count(), 1);
  assert.equal(await main.getByRole("textbox", { name: "Actor ID", exact: true }).inputValue(), "look-operator");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const [current, expected] of [
    ["empty", "No matching records."],
    ["501", "This history source is not configured on this Fleet instance."],
    ["404", "This Fleet version does not expose this query. Upgrade the service."],
    ["invalid", "Fleet returned an invalid history response. Check the service version."],
    ["503", "History storage unavailable"],
  ]) {
    mode = current;
    await main.getByRole("button", { name: "Refresh", exact: true }).click();
    await records.getByText(expected, { exact: true }).waitFor();
    assert.equal(await records.getByRole("listitem").count(), 0);
  }
  mode = "normal";
  await records.getByRole("button", { name: "Try again" }).click();
  await records.getByText("Failed", { exact: true }).waitFor();
});
