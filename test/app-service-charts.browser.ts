import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const app = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("Lark distinguishes incomplete counts and averages only complete UTC dates without reading messages", async t => {
  let ready = false, reads = 0;
  const page = await openDeck(t, "lark/apps/" + app, async p => {
    await p.addInitScript(id => localStorage.setItem("deck.app", id), app);
    await p.setViewportSize({ width:390,height:844 });
    await p.route("**/api/lark/**/overview*", async route => {
      reads++;
      const response = await route.fetch(), o = await response.json();
      o.messages = [{day:"2026-12-07",count:"0"},{day:"2026-12-14",count:"10"},{day:"2026-12-15",count:"39"},{day:"2026-12-21",count:"1000"}];
      o.messagesCountedUntil = ready ? "2026-12-21T11:00:00Z" : null;
      await route.fulfill({ response,json:o });
    });
  });
  const chart = page.getByRole("region", {name:"Messages per day"});
  await chart.getByText(/still counting/).waitFor();
  assert.equal(await chart.getByText("No messages in the last 30 days.").count(),0);
  assert.equal(await chart.getByRole("button", {name:"Weekday"}).count(),0);
  ready = true; await page.reload();
  const weekday = chart.getByRole("button",{name:"Weekday",exact:true}); await weekday.waitFor();
  const before = reads;
  await weekday.click();
  const rows = chart.getByRole("listitem"); await rows.first().waitFor();
  assert.equal(await rows.count(),2);
  assert.equal(await rows.first().locator("b").innerText(), "5");
  await rows.first().getByText("Mon", {exact:true}).waitFor();
  await rows.first().getByText("2 days", {exact:true}).waitFor();
  assert.equal(await rows.last().locator("b").innerText(), "39");
  await rows.last().getByText("Tue", {exact:true}).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await chart.getByRole("button",{name:"Date",exact:true}).click();
  await chart.locator('[data-slot="chart"]').waitFor();
  assert.equal(reads,before);
});

test("Bell can retry an unread interval without requesting all intervals or showing a false zero", async t => {
  let failed = true, empty = false;
  const seen = new Map<string,number>();
  const page = await openDeck(t, "bell", async p => {
    await p.route("**/api/bell/**/overview?*", async route => {
      const hours = new URL(route.request().url()).searchParams.get("hours")!;
      seen.set(hours,(seen.get(hours) ?? 0)+1);
      if (failed && hours === "3") await route.fulfill({status:503,json:{message:"interval unavailable"}});
      else if (empty) {
        const response = await route.fetch(), overview = await response.json();
        await route.fulfill({ response, json: { ...overview, channels: [] } });
      } else await route.continue();
    });
  });
  const chart = page.getByRole("region",{name:"Over time",exact:true});
  await chart.getByRole("alert").waitFor();
  assert.equal(await chart.locator('[data-slot="chart"]').count(),0);
  const before = new Map(seen); failed=false;
  await chart.getByRole("button",{name:"Retry unread intervals"}).click();
  await chart.locator('[data-slot="chart"]').waitFor();
  for (const [hour,n] of before) assert.equal(seen.get(hour), n + Number(hour === "3"));
  empty = true; await page.reload();
  await chart.getByText("No deliveries in this period.").waitFor();
  assert.equal(await chart.getByRole("alert").count(), 0);
});
