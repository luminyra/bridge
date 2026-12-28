import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const late = "b2a7b5fe-0000-4000-8000-000000000021";

test("the workspace and its picker find apps beyond the first page by name or partial ID", async (t) => {
  const page = await openDeck(t, "apps", async (p) => {
    await p.route("**/api/ward/v1/apps", async (r) => {
      const response = await r.fetch();
      const { apps } = await response.json();
      const added = Array.from({ length: 21 }, (_, i) => ({ ...apps[0], appId: i === 20 ? late : "c7a0aabc-0000-4000-8000-" + String(i).padStart(12, "0"), name: i === 20 ? "Second-page app" : "Catalogue " + i, createTime: "2030-01-01T00:00:00Z", iconUrl: "" }));
      await r.fulfill({ response, json: { apps: [...apps, ...added] } });
    });
  });
  const main = page.getByRole("main");
  const search = main.getByRole("searchbox");
  await main.getByRole("button", { name: "Next page" }).click();
  await search.fill("SECOND-PAGE");
  const found = main.getByRole("link", { name: /Second-page app/ });
  await found.waitFor();
  assert.equal(await main.locator("tbody tr").count(), 1);
  await search.fill(late.slice(0, 8).toUpperCase());
  await found.waitFor();
  await search.fill("not-a-real-match");
  await main.getByText("No matches.").waitFor();
  await main.getByRole("button", { name: /Clear/ }).click();
  assert.equal(await search.inputValue(), "");
  const trigger = page.getByRole("button", { name: /Pick another/ });
  await trigger.click();
  const input = page.getByRole("combobox", { name: "Search by app name or ID" });
  await input.fill("no-app-matches");
  await page.getByRole("dialog").getByText("No matches.").waitFor();
  await input.fill(late.slice(0, 8));
  await page.getByRole("option", { name: "Second-page app" }).waitFor();
  await input.press("Enter");
  await page.getByRole("button", { name: /App: Second-page app/ }).waitFor();
  await trigger.click();
  assert.equal(await input.inputValue(), "");
  await page.getByRole("option", { name: "Every app" }).click();
  await page.getByRole("button", { name: /App: Every app/ }).waitFor();
});

test("a Coffer grant reaches the 201st credential, retries that page, and omits disabled choices", async (t) => {
  const reads: string[] = [];
  let writes = 0, fail = true;
  const page = await openDeck(t, "coffer/grants", async (p) => {
    await p.route("**/api/coffer/v1/credentials?**", async (route) => {
      const u = new URL(route.request().url());
      const cursor = u.searchParams.get("cursor") ?? "";
      if (cursor) assert.equal(cursor, "page-two");
      reads.push(cursor);
      if (cursor && fail) { await route.fulfill({ status: 503, json: { detail: "Temporary error" } }); return; }
      const items = Array.from({ length: cursor ? 2 : 200 }, (_, i) => {
        const n = cursor ? 201 + i : i + 1;
        return { id: "id-" + n, name: "Credential " + n, provider: "github", kind: "token", active: n === 201, created_at: "2026-01-01T00:00:00Z", version: 1 };
      });
      await route.fulfill({ json: { items, ...(!cursor && { next: "page-two" }) } });
    });
    p.on("request", (r) => { if (r.method() === "POST" && new URL(r.url()).pathname.endsWith("/v1/grants")) { writes++; assert.equal(r.postDataJSON().credential_id, "id-201"); } });
  });
  await page.getByRole("button", { name: "New grant" }).click();
  const form = page.getByRole("dialog", { name: "New grant" });
  await form.getByLabel("Machine", { exact: true }).fill("01a2a202-8db2-72e1-b280-002527dc3780");
  await form.getByLabel("Credential", { exact: true }).click();
  const search = page.getByRole("combobox", { name: /Search loaded credentials/ });
  await search.fill("ID-201");
  await page.getByRole("button", { name: "Load more credentials" }).click();
  const retry = page.getByRole("button", { name: "Retry credential lookup" });
  await retry.waitFor();
  fail = false;
  await retry.click();
  const choice = page.getByRole("option", { name: /Credential 201/ });
  await choice.waitFor();
  await search.fill("");
  assert.equal(await page.getByRole("option").count(), 1);
  await choice.click();
  await form.getByLabel("Action", { exact: true }).click();
  await page.getByRole("option", { name: "Comment on an issue" }).click();
  await form.getByLabel("Repository").fill("shanyu/bookstore");
  await form.getByRole("button", { name: "New grant", exact: true }).click();
  await form.waitFor({state:"hidden"});
  assert.equal(writes, 1);
  assert.ok(reads.filter((c) => c === "page-two").length >= 2);
});
