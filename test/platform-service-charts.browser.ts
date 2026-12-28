import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

test("Fleet activity uses the fleet summary even when the list search finds no agents", async t => {
  const page = await openDeck(t, "fleet");
  const chart = page.getByRole("list", { name: "Agent activity" });
  await chart.waitFor();
  const full = await chart.innerText();
  const base = page.url().split("#")[0];
  await page.goto(base + "#/fleet/agents");
  const updated = page.waitForResponse(r => r.url().includes("/api/fleet/api/agents?") && r.url().includes("no-such-agent"));
  await page.getByRole("searchbox", {name: "Search agents"}).fill("no-such-agent");
  const {total, summary} = await (await updated).json();
  assert.equal(total, 0);
  assert.ok(summary.total > 0);
  await page.goto(base + "#/fleet");
  await chart.waitFor();
  assert.equal(await chart.innerText(), full);
});

test("Berth charts only the visible matches and keeps installations separate from plugin definitions", async t => {
  const page = await openDeck(t, "berth");
  const chart = page.getByRole("region", {name:"Plugin runtimes"});
  await chart.getByText("Hosted", {exact:false}).waitFor();
  assert.equal(await chart.getByRole("listitem").count(), 2);
  const search = page.getByRole("searchbox", {name:"Search plugins"});
  await search.fill("Observatory");
  await chart.getByText("Remote", {exact:false}).waitFor();
  assert.equal(await chart.getByRole("listitem").count(), 1);
  await search.fill("no-such-package");
  await chart.waitFor({state:"hidden"});
  await page.goto(page.url().split("#")[0]+"#/berth/installs");
  await page.getByRole("region", {name:"Installation status"}).getByText("Enabled", {exact:false}).waitFor();
});

test("Coffer discloses truncated credential coverage, and does not turn read errors into zeroes", async t => {
  let failed = false;
  const page = await openDeck(t, "coffer", async p => {
    await p.route("**/api/coffer/v1/credentials?*", async r => {
      if (new URL(r.request().url()).searchParams.get("limit") !== "200") return r.continue();
      if (failed) return r.fulfill({status:503, json:{status:503,detail:"Cannot read credential inventory"}});
      const response = await r.fetch();
      const source = (await response.json()).items[0];
      await r.fulfill({response,json:{items:[{...source,name:"Inactive",active:false},{...source,id:"extra",name:"Expired sample",active:true,expires_at:"2000-01-01T00:00:00Z"}],next:"another-page"}});
    });
  });
  const chart = page.getByRole("region", {name:"Credential health"});
  await chart.getByText(/First 2 visible credentials/).waitFor();
  assert.deepEqual(await chart.getByRole("listitem").allTextContents(), ["Expired1", "Disabled1"]);
  failed = true;
  await page.reload();
  await page.getByRole("main").getByRole("alert").first().waitFor();
  assert.equal(await chart.count(), 0);
});
