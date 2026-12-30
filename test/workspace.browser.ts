import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

test("workspace opens on pending work and alerts, combines scope and status, and remembers favorites", async (t) => {
  const seen = new Map<string, number>();
  const page = await openDeck(t, "", async (p) => {
    p.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      seen.set(path, (seen.get(path) ?? 0) + 1);
    });
  });
  const main = page.getByRole("main");
  const button = (name: RegExp) => main.getByRole("button", { name });
  await main.getByRole("button", { name: /^Needs attention/, pressed: true }).waitFor();
  await main.getByRole("link", { name: "See disputes" }).first().waitFor();
  await main.getByText("Checking services…").waitFor({ state: "hidden" });
  const summaries = () => main.locator("[data-summary]:visible h2").allTextContents();
  const attention = new Set(await summaries());
  assert.ok(attention.size > 0);
  assert.equal(Number(await button(/^Needs attention/).locator("span").innerText()), attention.size);
  await button(/^Pending work/).click();
  const waiting = await summaries();
  await button(/^Alerts/).click();
  const alerts = await summaries();
  assert.deepEqual(attention, new Set([...waiting, ...alerts]));
  await button(/^Needs attention/).click();
  assert.equal(await main.getByRole("link", { name: "Open Flags" }).count(), 0);
  await button(/^All services/).click();
  await main.getByRole("link", { name: "Open Flags" }).waitFor();
  await button(/^Add Payments to favorites/).click();
  await main.getByText("Favorites", { exact: true }).waitFor();
  const scope = main.getByRole("combobox", { name: "Scope" });
  await scope.focus();
  await page.keyboard.press("Enter");
  const focusedOption = page.getByRole("option").and(page.locator(":focus"));
  await focusedOption.filter({ hasText: "All scopes" }).waitFor();
  await page.keyboard.press("End");
  await focusedOption.filter({ hasText: "Platform" }).waitFor();
  await page.keyboard.press("Enter");
  await page.getByRole("listbox").waitFor({ state: "hidden" });
  assert.equal(await scope.innerText(), "Platform");
  assert.equal(await main.getByRole("link", { name: "Open Payments" }).count(), 0);
  await main.getByText("Independent of the selected app").waitFor();
  await button(/^Pending work/).click();
  assert.equal(await main.getByRole("link", { name: "See disputes" }).count(), 0);
  await scope.click();
  await page.getByRole("option", { name: "App services", exact: true }).click();
  await main.getByRole("link", { name: "See disputes" }).first().waitFor();
  await main.getByText("Checking services…").waitFor({ state: "hidden" });
  for (const path of ["till/v1/me", "quay/v1/me", "lark/v1/admin/operator", "crew/api/crew", "tug/api/tug"])
    assert.equal(seen.get("/api/" + path), 1, path);
  await scope.click();
  await page.getByRole("option", { name: "All scopes", exact: true }).click();
  await button(/^Alerts/).click();
  await main.getByRole("link", { name: "Open Services", exact: true }).waitFor();
  for (const issue of [/cellar-llama has a problem/, /the settings cannot be read/]) {
    await main.getByText(issue).first().waitFor({ state: "visible" });
  }
  await page.reload();
  await button(/^Remove Payments from favorites/).click();
  await main.getByText("Favorites", { exact: true }).waitFor({ state: "hidden" });
});

test("the default review distinguishes a healthy scope from an unread service", async (t) => {
  const page = await openDeck(t, "", async (p) => {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.route("**/config.json", async (route) => {
      const response = await route.fetch();
      const config = await response.json();
      const { mast, coffer } = config.services;
      await route.fulfill({ response, json: { ...config, services: { mast, coffer } } });
    });
  }, "zh-CN");
  const main = page.getByRole("main");
  await main.getByText("已读取的服务摘要中没有符合条件的事项。").waitFor();
  await main.getByRole("link", { name: "凭据", exact: true }).waitFor();
  assert.equal(await main.getByRole("link", { name: "打开开关" }).count(), 0);
  const scope = main.getByRole("combobox", { name: "范围" });
  await scope.click();
  await page.getByRole("option", { name: "平台服务" }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.keyboard.press("Escape");
  assert.equal(await scope.innerText(), "全部范围");
  await scope.click();
  await page.getByRole("option", { name: "应用服务", exact: true }).click();
  assert.equal(await main.getByRole("link", { name: "凭据", exact: true }).count(), 0);
  await main.getByRole("link", { name: "服务目录" }).click();
  await page.waitForURL((url) => url.hash === "#/services");
});

test("exact services and apps beat local lookups when Enter is pressed inside Till", async (t) => {
  const page = await openDeck(t, "till/payments", undefined, "zh-CN");
  const search = async (query: string, expected: string) => {
    await page.getByRole("main").getByRole("table").first().waitFor();
    await page.getByRole("button", { name: /当前应用：全部应用/ }).waitFor();
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox").fill(query);
    await dialog.getByRole("option", { selected: true }).filter({ hasText: expected }).waitFor();
    await page.keyboard.press("Enter");
  };
  const start = page.url().split("#")[0];
  for (const [query, target] of [["IAM", "ward"], ["tug", "tug"], ["Identity", "ward"]]) {
    await search(query, target);
    await page.waitForURL((url) => url.hash.startsWith("#/" + target));
    await page.goto(start + "#/till/payments");
    await page.reload();
  }
  await search("Fieldnotes", "Fieldnotes");
  await page.waitForURL((url) => url.hash.includes("app=01a2a202-8d51-76f5-a2d8-edf9261bb394"));
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("dialog").getByRole("combobox").fill("pay_123456");
  await page.getByRole("option", { selected: true }).filter({ hasText: "pay_123456" }).waitFor();
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.hash.includes("q=pay_123456"));
});

test("a service finishing its sign-in leaves an open host search in place", async (t) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  t.after(() => release());
  const page = await openDeck(t, "till/payments", async (p) => {
    await p.route("**/api/till/v1/me", async (route) => {
      await gate;
      await route.continue();
    });
  });
  await page.getByRole("button", { name: /Every app/ }).first().waitFor();
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").fill("IAM");
  await dialog.getByRole("option", { selected: true }).filter({ hasText: "ward" }).waitFor();
  release();
  await page.locator("main table").first().waitFor();
  assert.equal(await dialog.getByRole("combobox").inputValue(), "IAM");
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.hash.startsWith("#/ward"));
});

test("the directory keeps a multi-word search through a service visit and reload", async (t) => {
  const page = await openDeck(t, "services", undefined, "zh-CN");
  const main = page.getByRole("main");
  const search = main.getByRole("searchbox");
  await search.pressSequentially("IAM security");
  const identity = main.getByRole("link", { name: /身份与访问/ });
  await identity.waitFor();
  await page.waitForFunction(() => new URLSearchParams(location.hash.split("?")[1]).get("q") === "IAM security");
  assert.equal(await main.getByRole("link").count(), 1);
  await identity.click();
  await page.waitForURL((url) => url.hash.startsWith("#/ward"));
  await page.goBack();
  await page.reload();
  await identity.waitFor();
  assert.equal(await search.inputValue(), "IAM security");
  await search.fill("xyz-no-such-service");
  await main.getByText("没有匹配的服务").waitFor();
  await main.getByRole("button").click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await search.evaluate((e) => e === document.activeElement), true);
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
  await other.getByRole("searchbox").fill("");
  await favorite(other).waitFor();
  await favorite(page).click();
  const pinned = (tab: typeof page) => favorite(tab).and(tab.locator('[aria-pressed="true"]'));
  await pinned(other).waitFor();
  await other.getByRole("main").getByRole("link", { name: /接口网关/ }).click();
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

test("a group identifies services whose access check failed", async (t) => {
  const page = await openDeck(t, "services", async (p) => {
    await p.route("**/api/tug/api/tug", (route) => route.fulfill({ status: 503 }));
  });
  const rail = page.locator(".deck-rail");
  const operations = rail.getByRole("region", { name: /Operations.*1 unavailable/ });
  const service = operations.getByRole("link", { name: /Services.*tug/ });
  await service.locator(".text-destructive").waitFor();
  await service.click();
  await page.waitForURL((url) => url.hash === "#/tug");
});

test("service directory, compact rail, keyboard selection and recent services", async (t) => {
  const page = await openDeck(t, "services", (p) => p.setViewportSize({ width: 1366, height: 768 }));
  const main = page.getByRole("main");
  const rail = page.locator(".deck-rail");
  await main.getByRole("searchbox").fill("IAM");
  await main.getByRole("link", { name: /Identity & access/ }).waitFor();
  assert.equal(await main.getByRole("link").count(), 1);
  for (const name of ["Security", "App services", "Gateways & connections", "AI services", "Operations"]) {
    const group = rail.getByRole("region", { name, exact: true });
    await group.getByRole("heading", { level: 2, name, exact: true }).waitFor();
    assert.ok(await group.getByRole("link").count() > 0);
  }
  const identity = rail.getByRole("link", { name: /Identity & access.*ward/ });
  const gateways = rail.getByRole("region", { name: "Gateways & connections", exact: true });
  await gateways.getByRole("link", { name: /API gateway.*quay/ }).waitFor();
  await gateways.getByRole("link", { name: /Connection gateway.*pier/ }).waitFor();
  await identity.focus();
  await identity.press("Enter");
  await page.waitForURL((u) => u.hash.startsWith("#/ward"));
  for (const [query, service] of [["IAM", "ward"], ["pier", "pier"], ["tug", "tug"]]) {
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    const input = dialog.getByRole("combobox");
    await input.fill(query);
    // A free-form user search also echoes "tug". Verify the selected destination.
    await dialog.getByRole("option", { selected: true }).and(page.locator(`[data-value="host service ${service}"]`)).waitFor();
    await input.press("Enter");
    await page.waitForURL((u) => u.hash.startsWith("#/" + service));
    await main.getByRole("heading", { level: 1 }).first().waitFor();
    if (service === "pier") await page.getByRole("navigation", { name: "Breadcrumb" }).getByText("Gateways & connections", { exact: true }).waitFor();
  }
  const current = rail.getByRole("region", { name: "Operations" }).getByRole("link", { name: /Services.*tug/ });
  assert.ok(["page", "location"].includes((await current.getAttribute("aria-current")) ?? ""));
  await rail.getByRole("link", { name: "Workspace", exact: true }).click();
  await main.getByText("Recent", { exact: true }).waitFor();
  await main.getByRole("link", { name: "Services · tug", exact: true }).waitFor();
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

test("the queue filters individual items and opens the service action", async (t) => {
  const page = await openDeck(t, "");
  const queue = page.getByRole("region", { name: "Work queue" });
  const alerts = queue.getByRole("list", { name: "Alert", exact: true });
  const pending = queue.getByRole("list", { name: "To do", exact: true });
  const dispute = alerts.getByRole("listitem").filter({ has: page.getByRole("link", { name: "See disputes" }) }).first();
  await dispute.getByText("till", { exact: true }).waitFor();
  await dispute.getByText("App unspecified", { exact: true }).waitFor();
  const chat = pending.getByRole("listitem").filter({ has: page.getByText("6 open reports", { exact: true }) });
  await chat.getByText("lark", { exact: true }).waitFor();
  await chat.locator(".deck-row-scope").getByText("山隅书店", { exact: true }).waitFor();
  await pending.getByRole("listitem").first().waitFor();
  await queue.getByRole("button", { name: "To do", exact: true }).click();
  assert.equal(await alerts.count(), 0);
  assert.ok(await pending.getByRole("listitem").count() > 0);
  await queue.getByRole("button", { name: "Alert", exact: true }).click();
  assert.equal(await pending.count(), 0);
  await dispute.getByRole("link", { name: "See disputes" }).click();
  await page.waitForURL((url) => url.hash.startsWith("#/till/disputes"));
});

test("app setup distinguishes unread services and confirms a single-service choice", async (t) => {
  const writes: string[] = [];
  const page = await openDeck(t, "apps/01a2a202-8d65-7045-88f4-0e773daed076", async (p) => {
    await p.route("**/api/crate/v1/admin/apps", (route) => route.fulfill({status: 503, json: {message: "Unavailable"}}));
    p.on("request", (r) => { if (r.url().includes("/api/") && r.method() !== "GET") writes.push(r.url()); });
  });
  const main = page.getByRole("main");
  await main.getByRole("heading", { name: "内部实验台", level: 1 }).waitFor();
  await main.getByRole("complementary").getByText("Unconfirmed", { exact: true }).waitFor();
  const list = main.getByRole("region", { name: "Service setup" });
  await list.getByRole("button", { name: /^Not set up/ }).click();
  assert.equal(await list.getByText("crate", { exact: true }).count(), 0);
  await list.getByRole("button", { name: "Set up Notices", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Set up services" });
  await dialog.getByRole("checkbox", { name: /^Notices/, checked: true }).waitFor();
  assert.equal(await dialog.getByRole("checkbox").count(), 1);
  assert.deepEqual(writes, []);
  await page.keyboard.press("Escape");
  await dialog.waitFor({state: "hidden"});
  await page.getByRole("button", {name: /App: 内部实验台/}).click();
  await page.getByRole("dialog").getByRole("button", { name: "External apps", exact: true }).click();
  await page.getByRole("option", {name: "山隅书店"}).click();
  await main.getByRole("heading", {name:"山隅书店",level:1}).waitFor();
  await page.waitForURL((url) => url.hash.includes("01a2a202-8d43-7a49-bd6d-8588e016ad4d"));
});

test("the service index stays in place and each console supplies its own page links", async (t) => {
  const page = await openDeck(t, "till/payments", async (p) => {
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.route("**/config.json", async (route) => {
      const response = await route.fetch();
      const config = await response.json();
      const { ward, till, quay } = config.services;
      await route.fulfill({ response, json: { ...config, services: { ward, till, quay } } });
    });
  }, "zh-CN");
  const rail = page.locator(".deck-rail");
  const payments = page.getByRole("navigation", { name: "支付页面导航" });
  await payments.getByRole("link", { name: "支付记录", exact: true }).waitFor();
  const gateway = rail.getByRole("link", { name: "接口网关", exact: true });
  const top = () => gateway.evaluate((el) => el.getBoundingClientRect().top);
  const initial = await top();
  assert.equal(await rail.getByRole("link", { name: "争议", exact: true }).count(), 0);
  assert.equal(await rail.getByRole("heading", { name: "运行与调度" }).count(), 0);
  assert.equal(await rail.locator(".deck-service-entry").count(), 3);
  await page.getByRole("banner").getByRole("button", { name: /当前应用/ }).waitFor();
  await payments.getByRole("link", { name: "争议", exact: true }).click();
  await page.waitForURL((url) => url.hash === "#/till/disputes");
  assert.equal(await top(), initial);
  await gateway.click();
  await page.getByRole("navigation", { name: "网关页面导航" }).getByRole("link").first().waitFor();
  assert.equal(await payments.count(), 0);
  assert.equal(await top(), initial);
  assert.equal(await page.getByRole("button", { name: /当前应用/ }).count(), 0);
});

test("a phone deep link reveals the selected service page within the scrollable strip", async (t) => {
  const page = await openDeck(t, "till/providers", (p) => p.setViewportSize({ width: 390, height: 844 }), "zh-CN");
  const nav = page.getByRole("navigation", { name: "支付页面导航" });
  const active = nav.getByRole("link", { name: "支付渠道", exact: true });
  await active.waitFor();
  await page.waitForFunction(() => {
    const el = document.querySelector('.deck-page-links'), active = el?.querySelector('[data-selected="true"]');
    return el && active && el.scrollLeft > 0 && active.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1;
  });
  assert.equal(await active.getAttribute("aria-current"), "page");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
