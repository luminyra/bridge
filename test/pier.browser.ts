import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "./integration.ts";

const status = "/api/pier/v1/admin/status";
test("Pier searches every route, paginates and shows a read-only node snapshot on mobile", async t => {
  const seen: string[] = [];
  const page = await openDeck(t, "pier", async p => {
    p.on("request", r => { if (r.url().includes("/api/pier/")) seen.push(r.method() + " " + new URL(r.url()).pathname); });
  });
  page.setDefaultTimeout(8000);
  const main = page.getByRole("main"), routes = main.getByRole("region", { name: "Service routes" });
  await main.getByText("pier-east-01", { exact: true }).waitFor();
  await main.getByRole("region", { name: "Connections" }).getByText("208", { exact: true }).waitFor();
  await main.getByRole("region", { name: "Admission usage" }).getByText("211", { exact: true }).waitFor();
  await routes.getByText("Page 1 of 2").waitFor();
  await routes.getByRole("button", { name: "Next page" }).click();
  await routes.getByRole("cell", {name:"delivery audit", exact:true}).waitFor();
  const input = routes.getByRole("textbox", { name: "Search name, ID or NATS subject" });
  await input.fill("gateway.delivery.AUDIT");
  await routes.getByRole("cell", {name:"delivery audit",exact:true}).waitFor();
  assert.equal(await routes.getByRole("row").count(), 2);
  await input.fill("12");
  await routes.getByText("gateway.delivery.audit", {exact:true}).waitFor();
  await input.fill("not-in-routes");
  await routes.getByText("No matches.", {exact:true}).waitFor();
  await input.fill("");
  await routes.getByText("Page 1 of 2").waitFor();
  await page.setViewportSize({ width:390, height:844 });
  await routes.getByRole("list").getByText("chat", {exact:true}).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(seen.length && seen.every(r => r === "GET " + status));
});

test("Pier distinguishes a ready empty node, a disconnected live node, and an unreadable response", async t => {
  let state: "empty" | "degraded" | "error" | "invalid" = "empty";
  const page = await openDeck(t, "pier", async p => {
    await p.route("**" + status, async route => {
      if (state === "error") return route.fulfill({ status:503, json:{error:"status temporarily unavailable"} });
      const data = await (await route.fetch()).json();
      if (state === "invalid") delete data.admission;
      if (state === "empty") Object.assign(data,{services:[],connections:0,pending:0,admission:{total:0,waiting:0,sources:0,users:0}});
      if (state === "degraded") Object.assign(data,{live:true, ready:false, nats_connected:false, identity_signing:false});
      await route.fulfill({json:data});
    });
  });
  const main=page.getByRole("main");
  const node=main.getByRole("region", {name:"Gateway node"});
  const refresh=main.getByRole("button", {name:"Refresh",exact:true});
  await main.getByText("No service routes are configured on this node.").waitFor();
  await main.getByRole("region", { name: "Connections" }).getByText("No admitted or authenticating connections.").waitFor();
  await node.getByText("Ready",{exact:true}).waitFor();
  state="degraded"; await refresh.click();
  for (const text of ["Not ready","Live","Disconnected","Off"]) await node.getByText(text,{exact:true}).waitFor();
  state="error"; await refresh.click();
  await main.getByRole("alert").getByText("status temporarily unavailable").waitFor();
  assert.equal(await node.count(),0);
  state="invalid"; await main.getByRole("button", {name:"Try again"}).click();
  await main.getByRole("alert").getByText(/invalid status response/).waitFor();
  state="empty"; await main.getByRole("button", {name:"Try again"}).click();
  await node.getByText("Ready",{exact:true}).waitFor();
});

test("a NATS outage on the responding Pier node reaches the workspace alert queue", async t => {
  const page = await openDeck(t, "", async p => {
    await p.route("**/config.json", async route => {
      const config = await (await route.fetch()).json();
      config.services={pier:{ server:"/api/pier/look-degraded/" }};
      await route.fulfill({json:config});
    });
  }, "zh-CN");
  const main=page.getByRole("main");
  await main.getByText("NATS 已断开", {exact:true}).first().waitFor();
  await main.getByText("节点尚未就绪", {exact:true}).first().waitFor();
  assert.equal(await main.getByText(/NATS 已连接/).count(), 0);
  const issue=main.locator('li[data-service="pier"]').filter({hasText:"NATS 已断开"});
  await issue.getByRole("link", {name:"查看节点"}).click();
  await page.waitForURL(url=>url.hash==="#/pier");
  const node=main.getByRole("region", {name:"网关节点"});
  for (const text of ["存活","未就绪","已断开"]) await node.getByText(text,{exact:true}).waitFor();
});

test("a poll that fails keeps the configuration being edited, and older audit events can be read", async t => {
  let down = false;
  const release = { revision:4, at:"2026-12-30T08:00:00Z", actor:"ops", services:[{id:1,name:"chat",subject:"",timeout_ms:0}], limits:{rate:5,burst:10,max_sessions:100} };
  const node = { node:"pier-a", version:"0.27.2", revision:4, online:true, draining:false, applied_drain:false, ready:true, connections:3, pending:0, requests:9, seen_at:"2026-12-30T08:00:00Z" };
  const event = (actor: string) => ({ at:"2026-12-30T08:00:00Z", actor, action:"publish", revision:4, result:"ok" });
  const page = await openDeck(t, "pier", async p => {
    await p.route("**" + status, async route => down
      ? route.fulfill({ status:503, json:{error:"status temporarily unavailable"} })
      : route.fulfill({ json:{ ...await (await route.fetch()).json(), control:true, can_write:true } }));
    await p.route("**/v1/admin/cluster", route => down
      ? route.fulfill({ status:503, json:{error:"cluster temporarily unavailable"} })
      : route.fulfill({ json:{ nodes:[node], releases:[release] } }));
    await p.route(/\/v1\/admin\/audit(\?|$)/, route => route.fulfill({ json: new URL(route.request().url()).searchParams.get("before") === "120"
      ? { events:[event("first operator")] } : { events:[event("latest operator")], next:120 } }));
  });
  page.setDefaultTimeout(8000);
  const main = page.getByRole("main");
  const audit = main.getByRole("region", {name:"Operation audit"});
  await audit.getByText("latest operator").waitFor();
  assert.equal(await audit.getByText("first operator").count(), 0);
  await audit.getByRole("button", {name:"Load older"}).click();
  await audit.getByText("first operator").waitFor();
  await audit.getByText("latest operator").waitFor();
  assert.equal(await audit.getByRole("button", {name:"Load older"}).count(), 0);

  await main.getByRole("button", {name:"Edit configuration"}).click();
  const rate = main.getByRole("spinbutton", {name:"Rate per second"});
  await rate.fill("42");
  down = true;
  await main.getByRole("button", {name:"Refresh",exact:true}).click();
  await main.getByText("cluster temporarily unavailable").waitFor();
  await main.getByText("status temporarily unavailable").waitFor();
  assert.equal(await rate.inputValue(), "42");
  down = false;
  await main.getByRole("button", {name:"Refresh",exact:true}).click();
  await main.getByText("status temporarily unavailable").waitFor({state:"hidden"});
  assert.equal(await rate.inputValue(), "42");

  await main.getByRole("button", {name:"Drain",exact:true}).click();
  await page.getByRole("alertdialog").getByText(/reconnect to other nodes\..*every client goes offline/).waitFor();
});
