import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const studio = "01a2a202-8d5b-7f81-9894-74224bdb64fe";
const harbor = "01a2a202-8d60-7a76-a67e-cdc8c056fd12";
for (const service of ["beacon", "parley", "berth"] as const) {
  test(service + " activates the selected business app only after confirmation and reads it back", async (t) => {
    let writes = 0;
    const page = await openDeck(t, "apps", async (p) => {
      p.on("request", (r) => {
        const url = new URL(r.url());
        if (r.method() === "POST" && url.pathname.endsWith("/enrollments")) {
          assert.ok(url.pathname.startsWith("/api/" + service + "/"));
          assert.deepEqual(r.postDataJSON(), { app_id: studio });
          writes++;
        }
      });
    });
    page.setDefaultTimeout(10000);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Internal apps", exact: true }).click();
    const card = main.getByRole("listitem").filter({ has: page.locator('a[href$="#/' + service + '"]') });
    await card.getByRole("button", { name: /Set up for an app/ }).click();
    const search = page.getByRole("combobox");
    await search.fill("8d5b-7f81");
    await page.getByRole("option", { name: /拾光影像工作室/ }).click();
    const section = main.locator("#" + service + "-app-access"),
      activate = section.getByRole("button", { name: /Enable .+ for app/ });
    await activate.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText(studio, { exact: true }).waitFor();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(writes, 0);
    await activate.click();
    const stored = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/enrollments"));
    await dialog.getByRole("button", { name: "Confirm enrollment" }).click();
    const response = await stored;
    assert.ok(response.ok());
    if (service === "parley") {
      assert.equal(response.headers()["cache-control"], "no-store");
      const key = dialog.getByRole("textbox", { name: "One-time backend key" });
      await key.waitFor();
      const value = await key.inputValue();
      assert.ok(value.length > 16);
      const persisted = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
      assert.ok(!persisted.includes(value));
      await page.keyboard.press("Escape");
      await key.waitFor();
      await dialog.getByRole("button", { name: "I saved the key. Close" }).click();
    }
    await section.getByText("Service enabled", { exact: true }).waitFor();
    await page.reload();
    await section.getByText("Service enabled", { exact: true }).waitFor();
    assert.equal(await activate.count(), 0);
    assert.equal(writes, 1);
    assert.equal(await page.getByRole("textbox", { name: "One-time backend key" }).count(), 0);
    if (service !== "berth") {
      await section.getByRole("link", { name: service === "beacon" ? /Open.*Beacon/ : /Open audio, video and meetings/i }).click();
      await page.waitForURL((u) => u.hash.startsWith("#/" + service));
      assert.equal(await page.evaluate(() => localStorage.getItem("deck.app")), studio);
    }
  });
}

test("a target without enrollment permission never offers the write action", async (t) => {
  let writes = 0;
  const page = await openDeck(t, "apps/" + studio + "?setup=parley", async (p) => {
    await p.route("**/api/parley/v1/admin/enrollments?**", (r) => r.fulfill({ status: 403, json: {} }));
    p.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/enrollments")) writes++;
    });
  });
  const section = page.locator("#parley-app-access");
  await section.getByText(/not prepared for enrollment/).waitFor();
  assert.equal(await section.getByRole("button", { name: /Enable .+ for app/ }).count(), 0);
  assert.equal(writes, 0);
});

test("a one-time key stays until it is saved, also when the service stops answering", async (t) => {
  let down = false;
  const page = await openDeck(t, "apps/" + harbor + "?setup=parley", async (p) => {
    await p.route("**/api/parley/v1/admin/operator", (r) => (down ? r.fulfill({ status: 503, json: {} }) : r.fallback()));
    p.on("response", (r) => {
      if (r.request().method() === "POST" && r.url().endsWith("/enrollments")) down = true;
    });
  });
  page.setDefaultTimeout(10000);
  const section = page.locator("#parley-app-access");
  await section.getByRole("button", { name: /Enable .+ for app/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirm enrollment" }).click();
  const key = dialog.getByRole("textbox", { name: "One-time backend key" });
  await key.waitFor();
  const value = await key.inputValue();
  // Coming back to the tab has the page read again what it may do.
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await page.waitForTimeout(4000);
  assert.equal(await key.inputValue(), value);
  down = false;
  await dialog.getByRole("button", { name: "I saved the key. Close" }).click();
  await section.getByText("Service enabled", { exact: true }).waitFor();
});
