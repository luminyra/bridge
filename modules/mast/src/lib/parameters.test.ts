import assert from "node:assert/strict";
import { test } from "node:test";

import type { Flag } from "./doc.ts";
import { goodParameter, groupByPrefix, matches, parameterOf, setParameters, withValue } from "./parameters.ts";

const limit = (value: number, more: Partial<Flag> = {}): Flag => ({ type: "int", variants: { value }, default: "value", ...more });

test("a flag that answers everybody alike is a parameter", () => {
  assert.deepEqual(parameterOf({ default: "on" }), { type: "bool", value: "true" });
  assert.deepEqual(parameterOf({ type: "bool", variants: { no: false, yes: true }, default: "no" }), { type: "bool", value: "false" });
  assert.deepEqual(parameterOf(limit(0)), { type: "int", value: "0" });
  assert.deepEqual(parameterOf({ type: "float", variants: { value: 0.5 }, default: "value" }), { type: "float", value: "0.5" });
  assert.deepEqual(parameterOf({ type: "string", variants: { value: " a\n" }, default: "value" }), { type: "string", value: " a\n" });
  assert.ok(parameterOf(limit(1, { rules: [], requires: [], killed: true, server_only: true })));
});

test("one that may answer otherwise, or is JSON, is none", () => {
  for (const flag of [
    limit(1, { rules: [{ id: "a", serve: "value" }] }),
    limit(1, { requires: [{ flag: "b" }] }),
    limit(1, { after: "2026-03-01T00:00:00Z" }),
    limit(1, { before: "2026-03-01T00:00:00Z" }),
    limit(1, { variants: { a: 1, value: 2 } }),
    limit(1, { variants: {} }),
    limit(1, { default: "gone" }),
    limit(1, { variants: { value: "1" } }),
    { type: "json", variants: { value: 1 }, default: "value" },
    { type: "bool", variants: { on: true }, default: "on" },
    { type: "bool", variants: { on: true, off: true }, default: "on" },
    { default: "gone" },
  ] as Flag[]) assert.equal(parameterOf(flag), undefined, JSON.stringify(flag));
  assert.equal(parameterOf(undefined), undefined);
});

test("a number is not empty, and an integer is safe and written in digits", () => {
  for (const good of ["0", "-1", " 20 ", "9007199254740991"]) assert.ok(goodParameter("int", good), good);
  for (const bad of ["", " ", "1.5", "1.0", "1e3", "007", "1,000", "9007199254740992", "9007199254740991.4", "true", "null"]) assert.ok(!goodParameter("int", bad), bad);
  for (const good of ["0.5", "-3", "1e3"]) assert.ok(goodParameter("float", good), good);
  for (const bad of ["", ".", "1e999", "NaN", '"1"']) assert.ok(!goodParameter("float", bad), bad);
  assert.ok(goodParameter("string", "") && goodParameter("string", " as it is "));
});

test("a value is changed, and nothing else of the flag", () => {
  const flag = limit(500, { description: "How many", server_only: true, salt: "s" });
  assert.deepEqual(withValue(flag, "800"), { ...flag, variants: { value: 800 } });
  assert.deepEqual(withValue({ default: "off", description: "x" }, "true"), { default: "on", description: "x" });
  assert.deepEqual(withValue({ type: "bool", variants: { no: false, yes: true }, default: "no" }, "true").default, "yes");
  assert.deepEqual(withValue({ type: "string", variants: { text: "a" }, default: "text" }, " b ").variants, { text: " b " });
});

test("edits go into the draft as it is now, unless it is not as it was seen", () => {
  const now = { flags: { a: limit(1), b: limit(2, { description: "theirs" }), c: limit(3), d: limit(4, { killed: true }), e: limit(5, { rules: [{ id: "r", serve: "value" }] }) } };
  const was = structuredClone(now);
  const { doc, moved } = setParameters(now, { a: { text: "10", seen: "1" }, b: { text: "20", seen: "2" } });
  assert.deepEqual(moved, []);
  assert.deepEqual(doc.flags, { ...was.flags, a: limit(10), b: limit(20, { description: "theirs" }) });
  assert.deepEqual(now, was, "the draft that was read stays");
  const seen = (key: string, value: string) => setParameters(now, { [key]: { text: "9", seen: value } }).moved;
  assert.deepEqual([seen("c", "2"), seen("d", "4"), seen("e", "5"), seen("gone", "1"), seen("constructor", "1")], [["c"], ["d"], ["e"], ["gone"], ["constructor"]]);
});

test("keys are grouped by what they begin with", () => {
  const groups = (...keys: string[]) => groupByPrefix(keys.map((key) => ({ key }))).map((g) => [g.prefix, ...g.items.map((i) => i.key)]);
  assert.deepEqual(groups("app_limit_b", "app_client_feed", "app_limit_a_long", "app_client_bill"), [["app_client_", "app_client_bill", "app_client_feed"], ["app_limit_", "app_limit_a_long", "app_limit_b"]]);
  assert.deepEqual(groups("search.page-size", "search.page-count", "solo", "search.min_score"), [["search.", "search.min_score", "search.page-count", "search.page-size"], ["", "solo"]]);
  assert.deepEqual(groups("a.b.c", "a.b.d", "a.x", "a.y", "z.z"), [["a.", "a.x", "a.y"], ["a.b.", "a.b.c", "a.b.d"], ["", "z.z"]]);
  assert.deepEqual(groups("mail-from", "mail-to"), [["mail-", "mail-from", "mail-to"]]);
  assert.deepEqual(groups(), []);
});

test("a parameter is found by its key or description", () => {
  assert.ok(matches(" PAGE", "search.page-size") && matches("每页", "search.page-size", "每页多少条") && matches("", "a"));
  assert.ok(!matches("other", "search.page-size"));
});
