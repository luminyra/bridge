import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRoute, parseStatus } from "./model.ts";

const snapshot = {node:"edge", version:"", live:true, ready:false, nats_connected:false, identity_signing:false, connections:0, pending:0, admission:{total:0,waiting:0,sources:0,users:0}, services:[]};
test("zero connections and an empty routing table are valid in a degraded snapshot", () => {
  assert.deepEqual(parseStatus(snapshot)?.routes, []);
  assert.equal(parseStatus(snapshot)?.ready, false);
  assert.equal(parseStatus({...snapshot,admission:{}}), undefined);
  assert.equal(parseStatus({...snapshot,nats_connected:undefined}), undefined);
});
test("Pier route labels can contain spaces and IDs sort numerically", () => {
  assert.deepEqual(parseRoute("65535 delivery audit logs.ack"), {id:65535,name:"delivery audit",subject:"logs.ack"});
  assert.deepEqual(parseStatus({...snapshot,services:["12 audit logs.audit", "2 sync events"]})?.routes.map(r => r.id), [2,12]);
  for (const bad of ["wrong", "no-id name topic", "0 name topic", "65536 name topic", "4  topic", "4 name "]) assert.equal(parseRoute(bad), undefined);
  assert.equal(parseStatus({...snapshot,services:["3 a a", "3 b b"]}),undefined);
});
