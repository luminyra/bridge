import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

test("workspace groups scopes, shows pending work and keeps favorites through reload", async (t) => {
  const seen = new Map<string, number>();
  const page = await openDeck(t, "", async (p) => {
    p.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      seen.set(path, (seen.get(path) ?? 0) + 1);
    });
  });
  const main = page.getByRole("main");
  const button = (name: RegExp) => main.getByRole("button", { name });
  await button(/^Add Payments to favorites/).click();
  await main.getByText("Favorites", { exact: true }).waitFor();
  await button(/^Platform/).click();
  assert.equal(await main.getByRole("link", { name: "Open Payments" }).count(), 0);
  await main.getByText("Independent of the selected app").waitFor();
  await button(/^Needs attention/).click();
  await main.getByRole("link", { name: "See disputes" }).first().waitFor();
  await main.getByText("Checking services…").waitFor({ state: "hidden" });
  for (const path of ["till/v1/me", "quay/v1/me", "lark/v1/admin/operator", "crew/api/crew", "tug/api/tug"])
    assert.equal(seen.get("/api/" + path), 1, path);
  await button(/^Alerts/).click();
  await main.getByRole("link", { name: "Open Services", exact: true }).waitFor();
  for (const issue of [/cellar-llama has a problem/, /the settings cannot be read/]) {
    await main.getByText(issue).first().waitFor({ state: "visible" });
  }
  await page.reload();
  await button(/^Remove Payments from favorites/).click();
  await main.getByText("Favorites", { exact: true }).waitFor({ state: "hidden" });
});

test("exact services and apps beat local lookups when Enter is pressed inside Till", async (t) => {
  const page = await openDeck(t, "till/payments", undefined, "zh-CN");
  const search = async (query: string) => {
    await page.getByRole("main").getByRole("heading", { level: 1 }).first().waitFor();
    await page.getByRole("button", { name: /当前应用：全部应用/ }).waitFor();
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox").fill(query);
    const chosen = dialog.getByRole("option", { selected: true });
    await chosen.waitFor();
    assert.match(await chosen.innerText(), new RegExp(({ IAM: "ward", tug: "tug", Identity: "ward", Fieldnotes: "Fieldnotes" } as Record<string, string>)[query]));
    await page.keyboard.press("Enter");
  };
  const start = page.url().split("#")[0];
  for (const [query, target] of [["IAM", "ward"], ["tug", "tug"], ["Identity", "ward"]]) {
    await search(query);
    await page.waitForURL((url) => url.hash.startsWith("#/" + target));
    await page.goto(start + "#/till/payments");
    await page.reload();
  }
  await search("Fieldnotes");
  await page.waitForURL((url) => url.hash.includes("app=01a2a202-8d51-76f5-a2d8-edf9261bb394"));
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("dialog").getByRole("combobox").fill("pay_123456");
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.hash.includes("q=pay_123456"));
});

test("directory search is bilingual and a visit in another tab preserves favorites", async (t) => {
  const page = await openDeck(t, "services", undefined, "zh-CN");
  const main = page.getByRole("main");
  for (const [query, label] of [["identity", "身份与访问"], ["IAM", "身份与访问"], ["payments", "支付"]]) {
    await main.getByRole("searchbox").fill(query);
    await main.getByRole("link", { name: new RegExp(label) }).waitFor();
    assert.equal(await main.getByRole("link").count(), 1);
  }
  const other = await page.context().newPage();
  await other.goto(page.url());
  const favorite = (tab: typeof page) => tab.getByRole("main").getByRole("button", { name: /支付/ });
  await favorite(other).waitFor();
  await favorite(page).click();
  const pinned = (tab: typeof page) => favorite(tab).and(tab.locator('[aria-pressed="true"]'));
  await pinned(other).waitFor();
  await other.getByRole("main").locator('a[href="#/quay"]').click();
  await other.getByRole("main").getByRole("heading", { level: 1 }).first().waitFor();
  await page.reload();
  await pinned(page).waitFor();
  await other.goBack();
  await pinned(other).click();
  await pinned(page).waitFor({ state: "hidden" });
});

test("Weir reports a failed status read even with usage data", async (t) => {
  const page = await openDeck(t, "", async (p) => {
    await p.route("**/api/weir/weir/v1/admin/status", (route) => route.fulfill({ status: 503, json: { message: "Unavailable" } }));
  });
  const main = page.getByRole("main");
  await main.getByRole("button", { name: /^Alerts/ }).click();
  await main.getByText("Could not read: service status").waitFor();
  await main.getByRole("button", { name: /^Needs attention/ }).click();
  await main.getByText("Could not read: service status").waitFor();
});

test("service directory, compact rail, keyboard selection and recent services", async (t) => {
  const page = await openDeck(t, "services", (p) => p.setViewportSize({ width: 1366, height: 768 }));
  const main = page.getByRole("main");
  const rail = page.locator(".deck-rail");
  await main.getByRole("searchbox").fill("IAM");
  await main.getByRole("link", { name: /Identity & access/ }).waitFor();
  assert.equal(await main.getByRole("link").count(), 1);
  for (const name of ["Plugins", "Operations"]) {
    const box = await rail.getByRole("link", { name, exact: true }).boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 768);
  }
  const toggle = rail.getByRole("button", { name: /collapse Security/ });
  await toggle.click();
  await rail.getByRole("link", { name: "Secrets" }).waitFor({ state: "hidden" });
  await toggle.click();
  for (const [query, service] of [["IAM", "ward"], ["tug", "tug"]]) {
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("dialog").getByRole("combobox").fill(query);
    await page.getByRole("option", { selected: true }).filter({ hasText: service }).waitFor();
    await page.keyboard.press("Enter");
    await page.waitForURL((u) => u.hash.startsWith("#/" + service));
    await main.getByRole("heading", { level: 1 }).first().waitFor();
  }
  await rail.getByRole("link", { name: "Workspace" }).click();
  await main.getByText("Recent", { exact: true }).waitFor();
  await main.getByRole("link", { name: "Services · tug" }).waitFor();
});

test("an executor leads to exactly its outstanding command and its Tide transitions", async (t) => {
  const page = await openDeck(t, "crew?node=worker-east");
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "View process" }).click();
  await page.waitForURL((u) => u.hash.startsWith("#/tide?process="));
  await main.getByText(/crew:fleet.agent.*ack/).waitFor();
  assert.equal(await main.getByText(/crew:fleet.agent.*lose/).count(), 0);
  await main.getByRole("link", { name: "Find outstanding command" }).first().click();
  await page.waitForURL((u) => u.hash.startsWith("#/crew?command="));
  await main.getByRole("link", { name: "View process" }).waitFor();
});

test("the public Weir endpoint is searched in Quay without copying a credential", async (t) => {
  const page = await openDeck(t, "weir/routes", async (p) => {
    await p.route("**/config.json", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.services.weir.public_url = "https://gateway:8443/relay";
      await route.fulfill({ response, json });
    });
    await p.route("**/api/quay/v1/resources*", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      for (const item of json.items) {
        if (item.name === "weir-models") item.spec.match = { hosts: ["gateway"], prefix: "/relay/v1" };
      }
      await route.fulfill({ response, json });
    });
  });
  await page.getByRole("link", { name: "Check endpoint in Quay" }).click();
  await page.waitForURL((u) => u.hash.startsWith("#/quay/routes?lookup="));
  await page.waitForFunction(() => [...document.querySelectorAll("main input")].some((i) =>
    (i as HTMLInputElement).value === "https://gateway:8443/relay/v1/models"));
  const result = page.getByText("GET gateway/relay/v1/models", { exact: true }).locator("..");
  await result.getByRole("link", { name: "weir-models", exact: true }).click();
  await page.waitForURL((u) => u.hash.startsWith("#/quay/routes/weir-models"));
});
