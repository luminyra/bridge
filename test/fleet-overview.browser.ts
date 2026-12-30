import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

test("Fleet opens on an instance summary; alerts identify a real worker or a search for failed agents", async t => {
  const calls: URL[] = [];
  const page = await openDeck(t, "fleet", async p => {
    await p.route("**/config.json", async r => {
      const response = await r.fetch(), config = await response.json();
      await r.fulfill({ response, json: { ...config, services: { fleet: config.services.fleet } } });
    });
    p.on("request", r => { if (r.url().includes("/api/")) calls.push(new URL(r.url())); });
    await p.route("**/api/fleet/api/agents?*", async r => {
      const response = await r.fetch(), data = await response.json();
      Object.assign(data.summary, { failed: 4, failedNames: ["审核 / A", "审核 / A", "异常 B"] });
      await r.fulfill({ response, json: data });
    });
  }, "zh-CN");
  const main = page.getByRole("main");
  await main.getByRole("heading", {level: 1, name: "运行概览"}).waitFor();
  assert.match(await page.title(), /运行概览 · 智能体工作台/);
  const queue = main.getByRole("region", {name: "需要处理"});
  const worker = queue.getByRole("link", {name: "查看节点"});
  await worker.waitFor();
  assert.equal(await worker.getAttribute("href"), "#/fleet/nodes?node=worker-west");
  const failed = queue.getByRole("link", {name: "查找智能体"});
  assert.equal(await failed.count(), 2);
  const match = new URLSearchParams((await failed.first().getAttribute("href"))!.split("?")[1]);
  assert.deepEqual([match.get("q"), match.get("status")], ["审核 / A", "failed"]);
  assert.equal(await queue.getByRole("link", {name:/查看全部异常/}).getAttribute("href"), "#/fleet/agents?status=failed");
  const kpi = main.getByText("在线节点空闲名额", {exact:true});
  await kpi.waitFor();
  assert.match(await kpi.locator("../..").innerText(), /3/);
  await main.getByRole("list", {name: "智能体运行分布"}).waitFor();
  await main.getByRole("region", {name: "资源汇总"}).getByText("进程树 CPU", {exact: true}).waitFor();
  assert.ok(calls.some(u => u.pathname === "/api/fleet/api/agents" && u.searchParams.get("limit") === "1"));
  assert.ok(!calls.some(u => u.pathname.includes("/agents/") || ["crew", "tide", "atoll", "isle"].some(s => u.pathname.startsWith("/api/" + s + "/"))));
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test("an unread agent catalog leaves the worker inventory available and does not report a healthy empty state", async t => {
  const page = await openDeck(t, "fleet", async p => {
    await p.route("**/api/fleet/api/agents?*", r => r.fulfill({ status:503, json:{error:"Summary unavailable"} }));
  });
  const main = page.getByRole("main");
  await main.getByRole("alert").getByText(/Summary unavailable/).waitFor();
  const attention = main.getByRole("region", {name:"Needs attention"});
  await attention.getByText("Agent status is unconfirmed.").waitFor();
  await attention.getByText("worker-west", {exact:true}).waitFor();
  assert.equal(await attention.getByText("No failed agents or offline workers.").count(), 0);
  assert.equal(await main.getByRole("list", {name:"Agent activity"}).count(), 0);
});

test("Fleet local-only mode keeps agent controls and labels the empty node inventory", async t => {
  const page = await openDeck(t, "fleet", async p => {
    await p.route("**/api/fleet/api/info", async r => {
      const response = await r.fetch();
      await r.fulfill({response, json:{...await response.json(), nodes:[]}});
    });
  });
  const main = page.getByRole("main");
  await main.getByText("No remote workers configured. Agents can still run locally.").waitFor();
  await main.getByRole("link", {name:"View all agents"}).waitFor();
});
