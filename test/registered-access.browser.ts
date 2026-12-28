import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("deployment guides confirm only the visible Parley tenant and Berth session app", async (t) => {
  const writes: string[] = [];
  let delegated = true, berthApp = "another-app";
  const page = await openDeck(t, "apps/" + shop, async (p) => {
    await p.route("**/api/parley/v1/admin/operator", (r) => r.fulfill({ json: { apps: delegated ? [shop] : ["another-app"] } }));
    await p.route("**/api/berth/v1/console/me", (r) => r.fulfill({ json: { appId: berthApp, userId: "operator", admin: true, operator: true } }));
    p.on("request", (r) => { if (r.method() !== "GET" && ["parley", "berth", "ward"].includes(new URL(r.url()).pathname.split("/")[2])) writes.push(r.url()); });
  });
  const parley = page.getByRole("region", { name: "Audio, video and meetings" });
  const berth = page.getByRole("region", { name: "Berth plugins" });
  await parley.getByRole("link", { name: "Open audio, video and meetings" }).waitFor();
  await berth.getByText(/identifies only the app used/).waitFor();
  assert.equal(await berth.getByRole("link", { name: "Open plugins" }).count(), 0);
  await parley.getByText("Deployment setup").click();
  await parley.getByText(/parley app-create APP_ID/).waitFor();
  await parley.getByText(/PARLEY_ADMIN_TENANTS/).waitFor();
  await berth.getByText("Deployment setup").click();
  await berth.getByText(/Berth TOML/).waitFor();
  assert.ok((await berth.innerText()).includes(shop));
  delegated = false;
  await parley.getByRole("button", { name: "Check access again" }).click();
  await parley.getByText(/cannot confirm both tenant registration and delegation/).waitFor();
  assert.equal(await parley.getByRole("link", { name: "Open audio, video and meetings" }).count(), 0);
  berthApp = shop;
  await berth.getByRole("button", { name: "Check access again" }).click();
  await berth.getByRole("link", { name: "Open plugins" }).waitFor();
  assert.deepEqual(writes, []);
});
