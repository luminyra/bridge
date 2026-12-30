import assert from "node:assert/strict";
import { test } from "node:test";
import { finishSignIn, readReturn } from "./sign-in.ts";

test("the answer of a sign-in is read from the query and taken out of it", () => {
  assert.deepEqual(readReturn("?a=1&berth_install=i1&berth_auth=confirm&berth_ticket=s.c%2B1"), { back: { install: "i1", outcome: "confirm", ticket: "s.c+1" }, rest: "?a=1" });
  assert.deepEqual(readReturn("?berth_install=i1&berth_auth=denied"), { back: { install: "i1", outcome: "denied", ticket: "" }, rest: "" });
  for (const search of ["", "?code=x&state=y", "?berth_install=i1"]) assert.deepEqual(readReturn(search), { rest: search });
});

test("a ticket is passed on as the signed-in user, and nothing else counts as connected", async () => {
  const sent: unknown[] = [];
  const api = { request: async (...args: unknown[]) => { sent.push(args); return undefined as never; } };
  await finishSignIn(api, { install: "i/1", outcome: "confirm", ticket: "t" }, "failed");
  assert.deepEqual(sent, [["installs/i%2F1:completeAuthorization", "POST", { ticket: "t" }]]);
  for (const outcome of ["denied", "expired", "failed", "confirm"]) await assert.rejects(finishSignIn(api, { install: "i1", outcome, ticket: "" }, "failed"), /^Error: failed$/);
  assert.equal(sent.length, 1);
});
