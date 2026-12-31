import assert from "node:assert/strict";
import { test } from "node:test";

import { failureOf, saidBy, toldOnce, unsure } from "./failure.ts";

test("ward's own words are kept, a proxy's page is not", () => {
  assert.equal(saidBy('{"title":"Bad Request","detail":"用户名已被使用"}'), "用户名已被使用");
  assert.equal(saidBy('{"title":"Forbidden"}'), "Forbidden");
  assert.equal(saidBy("<html>502 Bad Gateway</html>"), undefined);
  assert.equal(saidBy(""), undefined);
  assert.equal(saidBy("null"), undefined);
});

test("a failure without ward's words is told by its kind", () => {
  assert.deepEqual([0, 502, 404].map(failureOf), ["network", "server", "refused"]);
});

test("only ward's refusal says for sure that nothing changed", async () => {
  for (const e of [new TypeError("Failed to fetch"), { status: 0 }, { status: 502 }, { status: 408 }]) {
    assert.equal(unsure(e), true);
    await assert.rejects(toldOnce(Promise.reject(e), "look first"), { message: "look first" });
  }
  for (const status of [400, 401, 403, 409]) {
    assert.equal(unsure({ status }), false);
    await assert.rejects(toldOnce(Promise.reject(Object.assign(new Error("refused"), { status })), "look first"), { message: "refused" });
  }
  assert.equal(await toldOnce(Promise.resolve("s"), "look first"), "s");
});
