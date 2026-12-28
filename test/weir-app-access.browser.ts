import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const studio = "01a2a202-8d5b-7f81-9894-74224bdb64fe";
const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("an operator opens Weir for the current business app, chooses grants and reads back its verified link", async t => {
  const posts: string[] = [];
  const page = await openDeck(t, "apps/" + studio, async p => {
    p.on("request", r => { if (r.method() === "POST" && new URL(r.url()).pathname.endsWith("/weir/v1/admin/apps")) posts.push(r.postData()!); });
  });
  page.setDefaultTimeout(10000);
  const address = page.url();
  const access = page.getByRole("region", { name: "Weir model access" });
  await access.getByRole("button", { name: "Set up model access" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Name", {exact:true}).waitFor();
  assert.equal(await form.getByLabel("Name", {exact:true}).inputValue(), "拾光影像工作室");
  assert.equal(await form.getByRole("checkbox", {name:/Allow every provider/}).isChecked(), false);
  assert.equal(await form.getByRole("button", { name: "× *", exact:true }).count(), 0);
  await form.getByLabel("Allowed models", {exact:true}).fill("sonnet");
  await form.getByLabel("Allowed models", {exact:true}).press("Enter");
  await form.getByRole("checkbox", {name:"anthropic",exact:true}).click();
  await form.getByRole("button", {name:"Save",exact:true}).click();
  await form.waitFor({state:"hidden"});
  assert.equal(posts.length, 1);
  const body=JSON.parse(posts[0]);assert.deepEqual(body.allowed,["sonnet"]);assert.deepEqual(body.allowed_providers,["p-anthropic"]);
  assert.equal(body.ward_app_id,studio);assert.equal(body.ward_issuer,new URL(address).origin);
  await page.goto(address);
  const manage = access.getByRole("link", { name:"Manage model access" });await manage.waitFor();
  assert.ok((await manage.getAttribute("href"))?.includes("/weir/applications/"));
  assert.equal(await access.getByRole("button",{name:"Set up model access"}).count(),0);
  await page.goto(address.replace(studio,shop)); await access.getByText("Linked to Reading room",{exact:true}).waitFor();
  assert.equal(posts.length,1);
});

test("viewing business app details with a non-admin Weir account cannot create model access", async t => {
  let adminReads=0;
  const page=await openDeck(t,"apps/"+studio, async p=>{
    await p.route("**/api/weir/weir/v1/me", r=> r.fulfill({json:{member:{role:"member"}}}));
    p.on("request",r=>{if(new URL(r.url()).pathname.includes("/weir/v1/admin/apps"))adminReads++;});
  });
  const access=page.getByRole("region",{name:"Weir model access"});await access.getByText(/A Weir administrator/).waitFor();
  assert.equal(await access.getByRole("button", {name:"Set up model access"}).count(),0);assert.equal(adminReads,0);
});
