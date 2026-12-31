import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { Page, Route } from "playwright";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const open = async (t: TestContext, address: string, prepare?: (page: Page) => Promise<void>) => {
  const page = await openDeck(t, address, async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
    await prepare?.(p);
  });
  page.setDefaultTimeout(8000);
  return page;
};
const refresh = (page: Page) => page.getByRole("button", { name: "Refresh", includeHidden: true }).evaluate((button: HTMLElement) => button.click());

test("codes that are shown once stay when the page cannot be read again", async (t) => {
  let down = false;
  const flaky = (route: Route) => (down ? route.fulfill({ status: 503, json: { error: "service unavailable" } }) : route.fallback());
  const page = await open(t, "beacon/invitations", async (p) => {
    await p.route("**/api/beacon/v1/admin/invitations**", (r) =>
      r.fulfill({ json: r.request().method() === "POST" ? { batchId: "batch-1", items: [{ id: "invite-1", code: "SAMPLE-CODE" }] } : { items: [] } }),
    );
    for (const path of ["operator**", "summary**", "invitations**"]) await p.route("**/api/beacon/v1/admin/" + path, flaky);
  });
  await page.getByRole("button", { name: "Generate codes" }).click();
  await page.getByText("SAMPLE-CODE").waitFor();
  down = true;
  await refresh(page);
  await page.getByText("service unavailable").first().waitFor();
  assert.equal(await page.getByText("SAMPLE-CODE").isVisible(), true);
  // Refused outright, as after a change of roles, they stay as well.
  await page.route("**/api/beacon/v1/admin/invitations**", (r) => r.fulfill({ status: 403, json: { error: "forbidden" } }));
  await refresh(page);
  await page.getByText("forbidden").first().waitFor();
  assert.equal(await page.getByText("SAMPLE-CODE").isVisible(), true);
});

test("an edit goes back with its revision, and says when someone else was faster", async (t) => {
  let sent: Record<string, unknown> = {};
  const page = await open(t, "beacon", async (p) => {
    await p.route("**/api/beacon/v1/admin/catalog?*", async (r) => {
      const body = await (await r.fetch()).json();
      for (const item of body.items) item.revision = "7";
      return r.fulfill({ json: body });
    });
    await p.route("**/api/beacon/v1/admin/campaigns?*", (r) => {
      sent = r.request().postDataJSON();
      assert.equal(r.request().headers()["idempotency-key"], undefined);
      return r.fulfill({ status: 409, json: { error: "changed by someone else since it was read" } });
    });
  });
  await page.getByRole("listitem").filter({ hasText: "Open day" }).getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Open week");
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.getByText(/someone else changed this/).waitFor();
  assert.equal(sent.revision, "7");
  assert.equal(await dialog.getByLabel("Name").inputValue(), "Open week");
});

test("trying again after a lost reply creates under the same key", async (t) => {
  const keys: (string | undefined)[] = [];
  const page = await open(t, "beacon/sources", async (p) => {
    await p.route("**/api/beacon/v1/admin/channels?*", (r) => {
      keys.push(r.request().headers()["idempotency-key"]);
      return keys.length === 1 ? r.abort() : r.fallback();
    });
  });
  const channels = page.getByRole("region", { name: "Channels", exact: true });
  for (const tries of [2, 1]) {
    await channels.getByRole("button", { name: "New" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("Radio");
    if (tries === 2) {
      await dialog.getByRole("button", { name: "Save" }).click();
      await dialog.getByRole("alert").waitFor();
    }
    await dialog.getByRole("button", { name: "Save" }).click();
    await dialog.waitFor({ state: "detached" });
  }
  assert.ok(keys[0]);
  assert.equal(keys[1], keys[0]);
  assert.notEqual(keys[2], keys[0]);
});

test("a link says that its campaign has not started or is paused", async (t) => {
  const page = await open(t, "beacon/links", async (p) => {
    await p.route("**/api/beacon/v1/admin/catalog?*kind=links*", async (r) => {
      const body = await (await r.fetch()).json();
      Object.assign(body.related.campaigns.find((c: { id: string }) => c.id === "launch"), { starts_at: "2100-01-01T00:00:00Z" });
      Object.assign(body.related.campaigns.find((c: { id: string }) => c.id === "campaign-001"), { status: "paused" });
      return r.fulfill({ json: body });
    });
  });
  const row = (name: string) => page.getByRole("listitem").filter({ hasText: name });
  await row("Poster").getByText("Campaign not started").waitFor();
  assert.equal(await row("Poster").getByRole("button", { name: "QR code" }).count(), 0);
  await row("书展海报 001").getByText("Campaign paused").waitFor();
  await row("书展海报 002").getByText("Active", { exact: true }).waitFor();
});
