import assert from "node:assert/strict";
import test from "node:test";
import { findWeirLink } from "../src/lib/weir-link.ts";
test("legacy Weir lists are searched past the first page and only within the requested issuer", async () => {
  const calls: string[]=[];
  const app={id:"gateway", name:"gateway", ward_app_id:"shop", ward_issuer:"https://ward"};
  assert.deepEqual(await findWeirLink(app.ward_issuer, "shop", async q=>{
    calls.push(q.after || "");return q.after ? {apps:[app]} : {apps:[{...app, ward_issuer:"https://other"}],next:"later"};
  }),app);
  assert.deepEqual(calls,["","later"]);
  await assert.rejects(findWeirLink("a","b",async()=>({apps:[],next:"again"})), /cursor/);
});
