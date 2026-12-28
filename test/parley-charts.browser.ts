import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
test("room quota follows the authorized app and leaves missing counts unknown", async t => {
  let open: number | undefined = 7;
  const page = await openDeck(t, "parley", async p => {
    await p.addInitScript(id => localStorage.setItem("deck.app", id), shop);
    await p.route("**/api/parley/v1/admin/overview?*", async r => {
      const response = await r.fetch(), data = await response.json();
      assert.equal(new URL(r.request().url()).searchParams.get("app_id"), shop);
      await r.fulfill({ response, json: { ...data, maxOpen: 5, openSessions: open } });
    });
  });
  const main = page.getByRole("main"), refresh = main.getByRole("button", {name:"Refresh", exact:true});
  const meter = main.getByRole("meter", {name:"Open rooms / limit"});
  await main.getByText("2 above limit").waitFor();
  assert.equal(await meter.getAttribute("aria-valuetext"), "7 / 5");
  open = undefined; await refresh.click();
  await main.getByText("Room count or limit unavailable.").waitFor();
  assert.equal(await meter.count(), 0);
  open = 0; await refresh.click();
  await main.getByText("5 available").waitFor();
  assert.equal(await meter.getAttribute("aria-valuenow"), "0");
});

test("a connection publishing multiple tracks is counted once and unknown tracks remain unknown", async t => {
  const page = await openDeck(t, "parley", async p => { await p.addInitScript(id => localStorage.setItem("deck.app", id), shop); });
  await page.getByRole("button", {name:"Editorial review", exact:true}).click();
  const chart = page.getByRole("list", {name:"Publishing status by connection"});
  await chart.getByText("Not publishing").waitFor();
  assert.deepEqual(await chart.getByRole("listitem").allTextContents(), ["Publishing1", "Not publishing1"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:"Reader hotline", exact:true}).click();
  await chart.getByText("Status unknown").waitFor();
  assert.deepEqual(await chart.getByRole("listitem").allTextContents(), ["Status unknown1"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:"Audio rehearsal", exact:true}).click();
  await page.getByText("No active media room on the RTC node.").waitFor();
  assert.equal(await chart.count(), 0);
});

test("large rooms mount subscription rows only for the selected connection", async t => {
  const page = await openDeck(t, "parley", async p => {
    await p.addInitScript(id => localStorage.setItem("deck.app", id), shop);
    await p.route("**/api/parley/v1/admin/sessions/*/presence?*", r => r.fulfill({ json: {
      exists: true, observedAt: new Date().toISOString(), connections: Array.from({ length: 100 }, (_, i) => ({
        identity: 'viewer-' + i, published: {camera: false, microphone: false, screen: false},
        subscriptions: Array.from({ length: 9 }, (_, j) => ({publisher: 'feed-' + j, source: 'camera', connected: true, layer: j === 0 ? 'low' : j === 1 ? 'high' : undefined})),
      })),
    } }));
  });
  await page.getByRole("button", {name:"Editorial review", exact:true}).click();
  const details = page.getByRole("button", {name:"Subscriptions for viewer-0 (9)", exact:true});
  const mounted = page.getByRole("dialog").locator("li").filter({hasText: /^Camera from feed-/});
  await details.waitFor();
  assert.equal(await mounted.count(), 0);
  await details.click();
  await mounted.last().waitFor();
  assert.equal(await mounted.count(), 9);
  assert.equal(await mounted.filter({hasText: 'Low video layer'}).count(), 1);
  assert.equal(await mounted.filter({hasText: 'High video layer'}).count(), 1);
  await details.click();
  await mounted.first().waitFor({state:"detached"});
});

test("a full room pages and filters one snapshot without fetching again", async t => {
  let count = 100, samples = 0;
  const page = await openDeck(t, "parley", async p => {
    await p.addInitScript(id => localStorage.setItem("deck.app", id), shop);
    await p.route("**/api/parley/v1/admin/sessions/*/presence?*", route => {
      samples++;
      return route.fulfill({ json: {
        exists: true, observedAt: new Date().toISOString(), connections: Array.from({ length: count }, (_, i) => ({
          identity: "viewer-" + i, published: {camera: true, microphone: true, screen: false},
          subscriptions: Array.from({ length: 3 }, (_, j) => ({publisher: "feed-" + j, source: "camera", connected: true})),
        })),
      } });
    });
  });
  await page.getByRole("button", {name:"Editorial review", exact:true}).click();
  const activity = page.getByRole("region", {name:"Media activity"});
  const nav = activity.getByRole("navigation", {name:"Connection pages"});
  const next = nav.getByRole("button", {name:"Next"});
  const filter = activity.getByRole("searchbox", {name:"Filter by connection identity"});
  const mounted = activity.locator("li").filter({hasText:/^Camera from feed-/});
  const identity = (i: number) => activity.getByText("viewer-" + i, {exact:true});
  await identity(0).waitFor();
  assert.equal(await mounted.count(), 60);
  assert.equal(await identity(20).count(), 0);
  assert.equal(await nav.getByRole("button", {name:"Previous"}).isDisabled(), true);
  for (let i = 1; i <= 4; i++) await next.click();
  await identity(99).waitFor();
  assert.equal(await next.isDisabled(), true);
  await filter.fill("VIEWER-99");
  assert.equal(await mounted.count(), 3);
  assert.equal(await nav.count(), 0);
  assert.deepEqual(await activity.getByRole("list", {name:"Publishing status by connection"}).getByRole("listitem").allTextContents(), ["Publishing100"]);
  await filter.fill("missing");
  await activity.getByText("No connections match this identity.").waitFor();
  await filter.fill("");
  await identity(0).waitFor();
  await next.click();
  await next.click();
  assert.equal(samples, 1);
  count = 21;
  await activity.getByRole("button", {name:"Refresh activity"}).click();
  await nav.getByText("Page 2").waitFor();
  await identity(20).waitFor();
  assert.equal(await identity(40).count(), 0);
  assert.equal(await mounted.count(), 3);
  assert.equal(samples, 2);
});
