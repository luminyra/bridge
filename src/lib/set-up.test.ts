import assert from "node:assert/strict";
import { test } from "node:test";

import { type Plan, type Progress, runner, stepsOf, type Ways } from "./set-up.ts";

type N = "bell" | "till";
const plan: Plan<N> = { close: true, key: true, services: ["bell", "till"] };

function made(failing: string[]) {
  const calls: string[] = [];
  const doing = (what: string) => {
    calls.push(what);
    const at = failing.indexOf(what);
    if (at < 0) return Promise.resolve();
    failing.splice(at, 1);
    return Promise.reject(new Error(`no ${what}`));
  };
  const ways: Ways<N> = { close: () => doing("close"), makeKey: () => doing("makeKey").then(() => "rk_1"), serve: (n) => doing(`serve ${n}`), giveKey: (n, key) => doing(`giveKey ${n} ${key}`) };
  return { calls, ways };
}

test("everything is done in turn, with one key for all services", async () => {
  const { calls, ways } = made([]);
  assert.equal(await runner(ways, plan, () => {})(), true);
  assert.deepEqual(calls, ["close", "makeKey", "serve bell", "giveKey bell rk_1", "serve till", "giveKey till rk_1"]);
});

test("registration must be closed before provisioning, including on retry", async () => {
  const { calls, ways } = made(["close", "makeKey"]);
  const run = runner(ways, plan, () => {});
  assert.equal(await run(), false);
  assert.deepEqual(calls, ["close"]);
  calls.length = 0;
  assert.equal(await run(), false);
  assert.deepEqual(calls, ["close", "makeKey", "serve bell", "serve till"]);
  calls.length = 0;
  assert.equal(await run(), true);
  assert.deepEqual(calls, ["makeKey", "giveKey bell rk_1", "giveKey till rk_1"]);
});

test("a service that fails holds up no other, and trying again does the rest alone", async () => {
  const { calls, ways } = made(["serve bell", "giveKey till rk_1"]);
  let last: Progress<N> = {};
  const run = runner(ways, plan, (p) => { last = p; });
  assert.equal(await run(), false);
  assert.deepEqual(last["serve bell"], { state: "failed", error: "no serve bell" });
  assert.equal(last["giveKey bell"]?.state, "waiting", "it gets no key");
  assert.equal(last["serve till"]?.state, "done");
  calls.length = 0;
  assert.equal(await run(), true);
  assert.deepEqual(calls, ["serve bell", "giveKey bell rk_1", "giveKey till rk_1"]);
});

test("without a key the services are set up all the same", async () => {
  const { calls, ways } = made(["makeKey"]);
  assert.equal(await runner(ways, plan, () => {})(), false);
  assert.deepEqual(calls, ["close", "makeKey", "serve bell", "serve till"]);
  assert.deepEqual(stepsOf({ close: false, key: false, services: ["bell"] }), ["serve bell"]);
  assert.deepEqual(stepsOf({ close: false, key: true, services: [] }), []);
});
