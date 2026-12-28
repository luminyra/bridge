import assert from "node:assert/strict";
import { test } from "node:test";

import { type Ask, look, lookInPool, nameOf, onePerPool } from "./people.ts";
import type { App, User } from "./ward-api.ts";

const id = "01a2a202-8db2-72e1-b280-002527dc3780";
const app = (appId: string, poolId = appId): App => ({ appId, name: appId, createTime: "", poolId, iconUrl: "" });
const none = { displayName: "", username: "", email: "", phone: "", userId: id };
const ada = { ...none, email: "ada@example.com" } as User;

// ward is one whose app a has Ada, with what it was asked.
function ward() {
  const asked: string[] = [];
  const ask: Ask = {
    byID: async (app, x) => (asked.push(`${app} id ${x}`), app === "a" && x === id ? ada : null),
    bySignIn: async (app, x) => (asked.push(`${app} ${x}`), app === "a" && x === ada.email ? [ada] : []),
  };
  return { ask, asked };
}

test("apps that share their users are asked once", async () => {
  assert.deepEqual(onePerPool([app("a"), app("b", "a"), app("c")]).map((a) => a.appId), ["a", "c"]);
  const { ask, asked } = ward();
  const found = await look(ask, [app("a"), app("b", "a"), app("c")], " ada@example.com ");
  assert.deepEqual(found.map((f) => [f.app.appId, f.user]), [["a", ada]]);
  assert.deepEqual(asked, ["a ada@example.com", "c ada@example.com"]);
});

test("an ID is looked up as one, in any case, beside what somebody signs in with", async () => {
  const { ask, asked } = ward();
  assert.deepEqual((await look(ask, [app("a")], id.toUpperCase())).map((f) => f.user), [ada]);
  assert.deepEqual(asked, [`a id ${id}`, `a ${id.toUpperCase()}`]);
  await assert.rejects(look({ ...ask, bySignIn: () => Promise.reject(new Error("away")) }, [app("a")], id), /away/);
});

test("a user is called by what there is", () => {
  assert.equal(nameOf(none), "01a2a202");
  assert.equal(nameOf({ ...none, email: "ada@example.com", username: "ada" }), "ada");
});

test("an ID is looked up both ways and matching the same user returns one row", async () => {
  const { ask, asked } = ward();
  assert.deepEqual(await lookInPool(ask, "a", id.toUpperCase()), [ada]);
  assert.deepEqual(asked, [`a id ${id}`, `a ${id.toUpperCase()}`]);
  assert.deepEqual(await lookInPool({ ...ask, bySignIn: async () => [ada] }, "a", id), [ada]);
  await assert.rejects(lookInPool({ ...ask, bySignIn: () => Promise.reject(new Error("away")) }, "a", id), /away/);
});
