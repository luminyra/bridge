import assert from "node:assert/strict";
import { test } from "node:test";

import type { UserLimits } from "./api.ts";
import { limitsFor } from "./limits.ts";
import { fresh } from "./rules.ts";

const usual: UserLimits = {
  sendRate: { max: 20, windowSeconds: "10" }, typingRate: { max: 30, windowSeconds: "10" }, searchRate: { max: 30, windowSeconds: "10" }, reportRate: { max: 0, windowSeconds: "60" },
  dailyUploads: "300", dailyUploadBytes: String(1024 ** 3), maxMentions: 50,
};
const form = limitsFor(usual);

test("an app that sets no limits goes by the usual ones, and sends none", () => {
  const d = form.read(fresh);
  assert.deepEqual(Object.values(d).map((x) => x.from), Array(7).fill("usual"));
  assert.deepEqual(d.send, { from: "usual", n: "20", window: { n: "10", unit: "second" } });
  assert.deepEqual(d.bytes, { from: "usual", n: "1", unit: "gigabyte" });
  assert.deepEqual(form.write(d, fresh), { limits: {} });
  assert.deepEqual(form.check(d), {});
});

test("limits that nobody changed are written back as they came", () => {
  const limits = { sendRate: { max: 5, windowSeconds: "90" }, typingRate: { max: 0, windowSeconds: "60" }, dailyUploads: "0", dailyUploadBytes: "1500", maxMentions: 3, tomorrow: 1 } as UserLimits;
  const rules = { ...fresh, limits };
  const d = form.read(rules);
  assert.deepEqual([d.send.from, d.typing.from, d.search.from, d.uploads.from, d.bytes.unit], ["own", "none", "usual", "none", "byte"]);
  assert.deepEqual(form.write(d, rules), { limits });
  // One changes, one goes back to the usual, and the others stay.
  const { sendRate: _, ...others } = limits;
  assert.deepEqual(form.write({ ...d, send: { ...d.send, from: "usual" }, report: { from: "own", n: "4", window: { n: "2", unit: "minute" } } }, rules), { limits: { ...others, reportRate: { max: 4, windowSeconds: "120" } } });
  assert.deepEqual(form.write({ ...d, bytes: { from: "own", n: "20", unit: "megabyte" } }, rules).limits?.dailyUploadBytes, String(20 * 1024 ** 2));
  assert.deepEqual(form.write({ ...d, send: { ...d.send, from: "none" } }, rules).limits?.sendRate, { max: 0, windowSeconds: "0" });
});

test("what lark would refuse of a limit is said beside it", () => {
  const d = form.read(fresh);
  const own = <T extends object>(v: T) => ({ ...v, from: "own" as const });
  assert.deepEqual(form.check({ ...d, send: { ...own(d.send), n: "0" }, search: { ...own(d.search), window: { n: "11", unit: "minute" } }, bytes: { ...own(d.bytes), n: "1025" }, mentions: { ...own(d.mentions), n: "501" } }), {
    send: ["number", { min: 1, max: 1_000_000 }], search: ["window"], bytes: ["number", { min: 1, max: 1024 }], mentions: ["number", { min: 1, max: 500 }],
  });
  // What is not in use is not checked.
  assert.deepEqual(form.check({ ...d, send: { ...d.send, n: "x" }, uploads: { from: "none", n: "" } }), {});
});
