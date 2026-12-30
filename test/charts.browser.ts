import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

test("the status chart respects scope and links to the responding service", async t => {
  const page = await openDeck(t, "", async p => {
    await p.route("**/config.json", async route => {
      const response = await route.fetch(), config = await response.json();
      config.services = { pier: config.services.pier, till: config.services.till };
      await route.fulfill({response, json: config});
    });
  }, "zh-CN");
  const main = page.getByRole("main"), chart = main.getByRole("region", {name: "服务状态分布"});
  const gateway = chart.getByRole("link", {name: "长连接网关 · 无待办或告警", exact: true});
  await gateway.waitFor();
  assert.equal(await chart.getByRole("link").count(), 2);
  await main.getByRole("combobox", {name: "范围"}).click();
  await page.getByRole("option", {name: "平台服务", exact: true}).click();
  assert.equal(await chart.getByRole("link").count(), 1);
  await gateway.focus(); await page.keyboard.press("Enter");
  await main.getByRole("region", {name:"连接", exact:true}).getByText("208", {exact:true}).waitFor();
});

test("the funnel reports the largest absolute drop and omits ratios without a baseline", async t => {
  let reached = [200, 150, 20];
  const page = await openDeck(t, "beacon/funnel", async p => {
    await p.addInitScript(() => localStorage.setItem("deck.app", "01a2a202-8d43-7a49-bd6d-8588e016ad4d"));
    await p.route("**/api/beacon/v1/admin/funnel?*", route => route.fulfill({json:{steps:reached.map((n,i) => ({name:["redirect","landing","ward.user.created"][i],count:n,unique:n,reached:n}))}}));
  });
  const report = page.getByRole("region", {name:"Conversion funnel"});
  await report.getByText("landing → ward.user.created", {exact:true}).waitFor();
  await report.getByText("130", {exact:true}).waitFor();
  assert.equal(await report.getByText("10.0%", {exact:true}).count(), 2);
  reached = [0,0,0]; await page.reload();
  await report.getByText("ward.user.created", {exact:true}).waitFor();
  assert.equal(await report.getByText("First-to-last conversion", {exact:true}).count(), 0);
  assert.equal(await report.getByText("—", {exact:true}).count(), 3);
  reached = []; await page.reload();
  await report.getByText("No funnel steps in this range.").waitFor();
});
