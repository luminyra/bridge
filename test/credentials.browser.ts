import assert from "node:assert/strict";
import { test } from "node:test";

import { openDeck } from "./integration.ts";

const lab = "01a2a202-8d65-7045-88f4-0e773daed076";
const till = "/api/till/v1/admin/apps";
const writeKey = till + "/" + lab + ":setWardKey";
const detail = "/api/till/v1/apps/" + lab;
const issue = "/api/ward/v1/apps/" + lab + "/secretKeys";

test("reopen an interrupted setup and repair just the missing credential", async (t) => {
  let enrolled = false, configured = false, refuse = true;
  const writes: string[] = [];
  const page = await openDeck(t, "apps/" + lab, async (p) => {
    await p.route("**/api/**", async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() === "GET") {
        if (path === till) return route.fulfill({ json: { apps: enrolled ? [{ appId: lab, enabled: true }] : [] } });
        if (path === detail) return route.fulfill({ json: { id: lab, ward_key_hint: configured ? "masked" : "" } });
        return route.continue();
      }
      writes.push(path);
      if (path === issue) {
        assert.deepEqual(req.postDataJSON(), { readOnly: true });
        return route.fulfill({ json: { secret: "rk_look" } });
      }
      if (path === till) enrolled = true;
      if (path === writeKey) {
        if (refuse) return route.fulfill({ status: 503, json: { detail: "temporarily unavailable" } });
        configured = true;
      }
      return route.fulfill({ json: {} });
    });
  });
  await page.getByRole("button", { name: "Set up Payments", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Set up", exact: true }).click();
  await page.getByText("Some of it failed.", { exact: false }).waitFor();
  assert.deepEqual(writes, [issue, till, writeKey]);
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).last().click();
  await page.reload();
  const row = page.locator("li.deck-app-row").filter({ hasText: "Payments" });
  await row.getByText("Credential missing", { exact: true }).waitFor();
  await row.getByRole("button", { name: "Configure credential" }).click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Configure credential" }).click();
  await confirm.getByText("temporarily unavailable").waitFor();
  refuse = false;
  await confirm.getByRole("button", { name: "Configure credential" }).click();
  await confirm.waitFor({ state: "hidden" });
  await row.getByRole("button", { name: "Configure credential" }).waitFor({ state: "hidden" });
  assert.equal(configured, true);
  await page.reload();
  await row.getByRole("link").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(await row.getByRole("button", { name: "Configure credential" }).count(), 0);
  assert.deepEqual(writes, [issue, till, writeKey, issue, writeKey, writeKey]);
  assert.ok(!(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes("rk_look"));
});

test("read-only operators see the missing credential without a write action", async (t) => {
  const page = await openDeck(t, "apps/" + lab, async (p) => {
    await p.route("**/api/till/v1/me", (r) => r.fulfill({ json: { settings: false } }));
    await p.route("**" + till, (r) => r.fulfill({ json: { apps: [{ appId: lab, enabled: true }] } }));
    await p.route("**" + detail, (r) => r.fulfill({ json: { id: lab, ward_key_hint: "" } }));
  });
  const row = page.locator("li.deck-app-row").filter({ hasText: "Payments" });
  await row.getByText("Credential missing", { exact: true }).waitFor();
  assert.equal(await row.getByRole("button", { name: "Configure credential" }).count(), 0);
});

test("a credential supplied by another operator is kept on confirmation", async (t) => {
  let alreadySupplied = false;
  const writes: string[] = [];
  const page = await openDeck(t, "apps/" + lab, async (p) => {
    await p.route("**" + till, (r) => r.fulfill({ json: { apps: [{ appId: lab, enabled: true }] } }));
    await p.route("**" + detail, (r) => r.fulfill({ json: { id: lab, ward_key_hint: alreadySupplied ? "masked" : "" } }));
    p.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/")) writes.push(new URL(r.url()).pathname); });
  });
  const row = page.locator("li.deck-app-row").filter({ hasText: "Payments" });
  await row.getByRole("button", { name: "Configure credential" }).click();
  alreadySupplied = true;
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Configure credential" }).click();
  await confirm.waitFor({ state: "hidden" });
  await row.getByText("Credential missing", { exact: true }).waitFor({ state: "hidden" });
  assert.deepEqual(writes, []);
});

test("Look can complete and read back a real key repair in the Chat fixture", async (t) => {
  const fieldnotes = "01a2a202-8d51-76f5-a2d8-edf9261bb394";
  const page = await openDeck(t, "apps/" + fieldnotes);
  const row = page.locator("li.deck-app-row").filter({ hasText: "lark" });
  await row.getByRole("button", { name: "Configure credential" }).click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Configure credential" }).click();
  await confirm.waitFor({ state: "hidden" });
  await page.reload();
  await row.getByRole("link").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(await row.getByText("Credential missing", { exact: true }).count(), 0);
  assert.equal(await row.getByRole("button", { name: "Configure credential" }).count(), 0);
});
