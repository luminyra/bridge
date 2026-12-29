import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const notes = "01a2a202-8d51-76f5-a2d8-edf9261bb394";
const made = "01a2a202-0000-7000-8000-00000000aaaa";

for (const version of ["legacy", "identifiers", "admission"]) {
  const legacy = version === "legacy";
  const followUp = version !== "identifiers";
  test(version === "admission" ? "provider admission closes before provisioning" : legacy ? "an old Ward must close sign-up before any services are provisioned" : "sign-up closes as part of creating the app", async (t) => {
    const sent: string[] = [];
    const page = await openDeck(t, "apps");
    let refuse = true;
    await page.route("**/api/**", async (route) => {
      const req = route.request();
      if (req.method() === "GET") return route.continue();
      const path = new URL(req.url()).pathname.slice(5);
      sent.push(path);
      if (path === "ward/v1/apps") {
        assert.equal(req.postDataJSON().closeSignUp, true);
        return route.fulfill({ json: { appId: made, name: "Fresh", signUp: legacy ? ["email"] : [], admission: version === "admission" ? "open" : undefined } });
      }
      if (path.endsWith(":setSignUp")) assert.deepEqual(req.postDataJSON(), legacy ? { identifiers: [] } : { identifiers: [], admission: "closed" });
      if (refuse && path.endsWith(":setSignUp")) return route.fulfill({ status: 503, json: { detail: "not yet" } });
      return route.fulfill({ json: path.endsWith("/secretKeys") ? { secret: "rk_look" } : {} });
    });
    await page.getByRole("button", { name: "Create app" }).click();
    const form = page.getByRole("dialog", { name: "Create app" });
    await form.getByLabel("Name").fill("Fresh");
    await form.getByRole("checkbox", { name: /^Payments/ }).click();
    await form.getByRole("button", { name: "Create" }).click();
    const close = `ward/v1/apps/${made}:setSignUp`;
    if (followUp) {
      await page.getByText("Sign-up may still be open.", { exact: false }).waitFor();
      assert.deepEqual(sent, ["ward/v1/apps", close]);
      refuse = false;
      await page.getByRole("button", { name: "Try again" }).click();
    }
    await page.getByText("Everything is set up.").waitFor();
    assert.deepEqual(sent, ["ward/v1/apps", ...(followUp ? [close, close] : []), `ward/v1/apps/${made}/secretKeys`, "till/v1/admin/apps", `till/v1/admin/apps/${made}:setWardKey`]);
  });
}

for (const scenario of ["old Till", "old Till duplicate", "create invalid", "list forbidden", "list unavailable", "create forbidden", "create not found", "create unavailable", "create conflict", "key not found"] as const) {
  test(`payment setup uses one contract: ${scenario}`, async (t) => {
    const standard = "/api/till/v1/admin/apps", old = "/api/till/v1/apps";
    const requests: string[] = [];
    let attempted = false;
    const page = await openDeck(t, "apps", async (page) => {
      await page.route("**/api/till/v1/**", async (route) => {
        const req = route.request(), path = new URL(req.url()).pathname;
        if (!(path === old || path.startsWith(standard) || path.endsWith("/ward-key"))) return route.continue();
        requests.push(`${req.method()} ${path}`);
        const error = (status: number) => route.fulfill({ status, json: { detail: scenario } });
        if (req.method() === "GET") {
          if (path === standard) {
            if (scenario.startsWith("old Till")) return error(404);
            if (scenario === "list forbidden") return error(403);
            if (scenario === "list unavailable") return error(503);
          }
          // Even if another operator set the app up, a refusal still stands.
          return route.fulfill({ json: { apps: attempted ? [{ [path === old ? "id" : "appId"]: made, enabled: true }] : [] } });
        }
        if (path === standard || path === old) {
          attempted = true;
          assert.deepEqual(req.postDataJSON(), path === old ? { id: made } : { appId: made });
          if (scenario === "old Till duplicate") return route.fulfill({ status: 400, json: { code: "TILL_INVALID_ARGUMENT", message: "till serves this app already.", field: "app_id" } });
          if (scenario === "create invalid") return error(400);
          if (scenario === "create forbidden") return error(403);
          if (scenario === "create not found") return error(404);
          if (scenario === "create unavailable") return error(503);
          if (scenario === "create conflict") return error(409);
        } else {
          assert.deepEqual(req.postDataJSON(), { key: "rk_look" });
          if (scenario === "key not found") return error(404);
        }
        return route.fulfill({ json: {} });
      });
      await page.route("**/api/ward/v1/apps**", async (route) => {
        if (route.request().method() === "GET") return route.continue();
        return route.fulfill({ json: route.request().url().endsWith("/secretKeys") ? { secret: "rk_look" } : { appId: made, name: "Fresh", signUp: [] } });
      });
    });
    await page.getByRole("button", { name: "Create app" }).click();
    const form = page.getByRole("dialog", { name: "Create app" });
    if (scenario.startsWith("list ")) {
      await page.waitForLoadState("networkidle");
      assert.ok(requests.includes(`GET ${standard}`));
      assert.ok(!requests.includes(`GET ${old}`));
      assert.equal(await form.getByRole("checkbox", { name: /^Payments/ }).count(), 0);
      return;
    }
    await form.getByLabel("Name").fill("Fresh");
    await form.getByRole("checkbox", { name: /^Payments/ }).click();
    await form.getByRole("button", { name: "Create" }).click();
    const refused = ["create invalid", "create forbidden", "create not found"].includes(scenario);
    await page.getByText(refused || scenario === "key not found" ? "Some of it failed." : "Everything is set up.").waitFor();
    const legacy = scenario.startsWith("old Till");
    assert.equal(requests.includes(`GET ${old}`), legacy);
    assert.deepEqual(requests.filter((x) => !x.startsWith("GET ")), [
      `POST ${legacy ? old : standard}`,
      ...(refused ? [] : [legacy ? `PUT ${old}/${made}/ward-key` : `POST ${standard}/${made}:setWardKey`]),
    ]);
  });
}

test("the payment's app scopes Find user even when a different app was selected", async (t) => {
  const asked: string[] = [];
  const page = await openDeck(t, "till/payments/pay_01kd4x7m0001q8r2v5w9z3", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), notes);
    p.on("request", (r) => {
      const app = new URL(r.url()).pathname.match(/^\/api\/ward\/v1\/apps\/([^/]+)\/users/);
      if (app) asked.push(app[1]);
    });
  });
  await page.getByRole("link", { name: "Find user" }).click();
  await page.waitForURL((u) => u.hash.startsWith("#/people?") && u.hash.includes(`app=${shop}`));
  await page.waitForLoadState("networkidle");
  assert.deepEqual([...new Set(asked)], [shop]);
});

test("an app unknown to Ward is not an empty search result", async (t) => {
  const page = await openDeck(t, "people?q=zhouyanqiu&app=01a2a202-8d5f-7be0-8d1c-5f0e9a7b3c21");
  await page.getByText("This app is unavailable in Ward.", { exact: false }).waitFor();
  assert.equal(await page.getByText("No user is called", { exact: false }).count(), 0);
  await page.getByRole("button", { name: "Search all apps" }).click();
  await page.getByRole("link", { name: /周砚秋/ }).first().waitFor();
  assert.ok(!page.url().includes("app="));
});

test("old history is erased and Ward users do not enter command history", async (t) => {
  const page = await openDeck(t, `ward/apps/${shop}/users`, async (p) => {
    await p.addInitScript(() => localStorage.setItem("ward.recent", JSON.stringify([{ title: "Previous operator", path: "/apps" }])));
  });
  await page.getByRole("main").getByText("周砚秋").first().waitFor();
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").fill("yanqiu.zhou@example.com");
  await dialog.getByRole("option", { name: /周砚秋/ }).click();
  await page.waitForURL((u) => u.hash.startsWith(`#/ward/apps/${shop}/users/`));
  await dialog.locator("[data-slot=record]").waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.keyboard.press("ControlOrMeta+k");
  await dialog.getByRole("combobox").waitFor();
  assert.equal(await dialog.getByText(/周砚秋|Previous operator/).count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("ward.recent")), null);
});
