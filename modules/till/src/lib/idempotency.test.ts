import assert from "node:assert/strict";
import { test } from "node:test";

import { answered, Once, toldOnce } from "./idempotency.ts";

function counter() {
  let n = 0;
  return () => `k${++n}`;
}

const failing = (error: unknown) => (key: string) => Promise.reject(Object.assign(error as object, { key }));

test("an attempt whose outcome is unknown keeps its key", async () => {
  const once = new Once(counter());
  for (const e of [new TypeError("Failed to fetch"), Object.assign(new Error(), { status: 503 }), Object.assign(new Error(), { status: 401 })]) {
    await assert.rejects(once.run(failing(e)));
    assert.equal((e as { key?: string }).key, "k1");
  }
  assert.equal(await once.run(async (key) => key), "k1");
});

test("an answered attempt gives the next one its own key", async () => {
  const once = new Once(counter());
  assert.equal(await once.run(async (key) => key), "k1");
  await assert.rejects(once.run(failing(Object.assign(new Error(), { status: 422 }))));
  assert.equal(await once.run(async (key) => key), "k3");
});

test("a secret whose answer was lost is not said to be safe to ask for again", async () => {
  assert.equal(await toldOnce(Promise.resolve("s"), "look first"), "s");
  for (const e of [new TypeError("Failed to fetch"), Object.assign(new Error("down"), { status: 502 })]) await assert.rejects(toldOnce(Promise.reject(e), "look first"), { message: "look first", cause: e });
  for (const status of [401, 409]) await assert.rejects(toldOnce(Promise.reject(Object.assign(new Error("refused"), { status })), "look first"), { message: "refused", status });
});

test("answered is a refusal only", () => {
  for (const status of [400, 403, 404, 409, 422]) assert.equal(answered({ status }), true);
  for (const e of [{ status: 500 }, { status: 503 }, { status: 401 }, new Error("x"), null]) assert.equal(answered(e), false);
});
