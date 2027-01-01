import assert from "node:assert/strict";
import { test } from "node:test";

import { count, time, typed } from "./times.ts";

test("durations are written in a unit and read back", () => {
  assert.equal(typed("2592000s", "day"), "30");
  assert.equal(typed("2160s", "minute"), "36");
  assert.equal(typed(undefined, "day"), "0");
  assert.equal(time("day", 0, 365).parse(" 30 "), "2592000s");
  assert.equal(time("day", 0, 365).parse("0.5"), "43200s");
  assert.equal(time("day", 0, 365).parse(typed("28800s", "day")), "28800s");
});

test("times keep to their bounds and to whole minutes", () => {
  const minutes = time("minute", 1, 30);
  assert.equal(minutes.safeParse("1").success, true);
  assert.equal(minutes.safeParse("30").success, true);
  for (const bad of ["", "0", "31", "1.5", "-5", "ten"]) assert.equal(minutes.safeParse(bad).success, false, bad);
});

test("counts are whole numbers within bounds", () => {
  assert.equal(count(3, 10).parse("3"), 3);
  for (const bad of ["", "2", "11", "4.5"]) assert.equal(count(3, 10).safeParse(bad).success, false, bad);
});
