import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const lost = "019b2038-cfc0-7fd4-9673-27f085ad18e7";
const review = "019b203e-1847-74d7-819b-90ca97b1f941";

test("Fleet follows the exact worker, Crew command and Tide process on a phone", async t => {
  const p = await openDeck(t, "fleet/nodes", page => page.setViewportSize({ width: 390, height: 844 }), "zh-CN");
  const main = p.getByRole("main");
  await main.getByRole("link", { name: /worker-west/ }).click();
  await main.getByRole("link", { name: "调度详情" }).click();
  const cmd = main.getByRole("region", { name: "调度命令", exact: true });
  await cmd.getByText(lost, {exact:true}).waitFor();
  assert.equal(await cmd.getByText(review).count(), 0);
  const timeline = main.getByRole("region", {name: "最近状态变更"});
  await timeline.getByText("执行中 → 结果未知").waitFor();
  assert.equal(await timeline.getByRole("listitem").count(), 1);
  assert.match(await timeline.getByRole("link").getAttribute("href") ?? "", new RegExp(lost + "$"));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.goto(p.url().split("#")[0] + "#/fleet/nodes?node=worker-east&command=" + lost);
  await main.getByText("当前节点返回的未完成命令中没有这条记录。").waitFor();
  assert.equal(await timeline.count(), 0);
});

test("Fleet-only and separately signed-in schedulers do not receive Fleet's bearer", async t => {
  const sidereads: string[] = [];
  const p = await openDeck(t, "fleet/nodes?node=worker-east", async page => {
    await page.route("**/config.json", async r => {
      const res = await r.fetch(), config = await res.json();
      config.services = { fleet: config.services.fleet, crew: { ...config.services.crew, client_id: "crew-independent" } };
      await r.fulfill({ response: res, json: config });
    });
    page.on("request", req => { if (["/api/crew/", "/api/tide/"].some(prefix => new URL(req.url()).pathname.startsWith(prefix))) sidereads.push(req.url()); });
  });
  const main = p.getByRole("main");
  await main.getByRole("link", {name:/代码审阅/}).waitFor();
  assert.equal(await main.getByRole("region", {name:"Outstanding commands"}).count(), 0);
  await p.goto(p.url().split("#")[0] + "#/fleet/nodes?node=worker-east&command=" + review);
  await main.getByText("This command is unavailable.").waitFor();
  assert.deepEqual(sidereads, []);
});

test("Tide denial hides the timeline without hiding the authorized command", async t => {
  let probes = 0;
  const p = await openDeck(t, "fleet/nodes?node=worker-west&command=" + lost, async page => {
    await page.route("**/api/tide/api/tide", async r => { probes++; await r.fulfill({ status: 403, json: {} }); });
  });
  const main = p.getByRole("main");
  await main.getByRole("region", {name:"Scheduling command"}).getByText(lost).waitFor();
  assert.equal(await main.getByRole("region", {name:"Recent transitions"}).count(), 0);
  assert.equal(await main.getByRole("link", {name:"Open in Tide"}).count(), 0);
  assert.equal(probes, 1, "Deck checks access once; the worker detail makes no second call");
});

test("legacy worker associations page through candidates and exclude fuzzy ID collisions", async t => {
  const offsets: string[] = [];
  const p = await openDeck(t, "fleet/nodes?node=worker-east", async page => {
    // Older hubs lack admission metadata and only support full-text search.
    await page.route("**/api/fleet/api/info", async r => {
      const res = await r.fetch(), data = await res.json();
      for (const node of data.nodes) delete node.admission;
      await r.fulfill({ response: res, json: data });
    });
    await page.route("**/api/fleet/api/agents?*", async r => {
      const q = new URL(r.request().url()).searchParams;
      if (q.get("q") !== "worker-east") return r.continue();
      offsets.push(q.get("offset")!);
      const res = await r.fetch(), data = await res.json();
      const first = { model:"model-a", workspace:"/work", status:"running", pid:121, session:"", node:"auto" };
      const hit = q.get("offset") === "20";
      await r.fulfill({ response: res, json:{...data,total:21,items:hit ? [{...first,id:"correct",name:"Exact",assignedNode:"worker-east"}] : Array.from({length:20},(_,i)=>({...first,id:"other-"+i,name:"Fuzzy candidate "+i,assignedNode:"worker-east-other"}))} });
    });
  });
  const chart = p.getByRole("region",{ name:"Assigned agents" });
  await chart.getByText("No agents on this page are assigned to this worker.").waitFor();
  assert.deepEqual([...new Set(offsets)], ["0"]);
  await chart.getByRole("button", {name:"Next"}).click();
  await chart.getByRole("link", {name:/Exact/}).waitFor();
  assert.equal(await chart.getByRole("link", {name:/Fuzzy/}).count(), 0);
  assert.deepEqual([...new Set(offsets)], ["0", "20"]);
});
