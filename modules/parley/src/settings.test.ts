import assert from "node:assert/strict";
import test from "node:test";

import { within } from "./settings-model.ts";

test("a limit is a whole number in the range that Parley tells", () => {
  const range = { min: 2, max: 100 };
  assert.equal(within(" 2 ", range), 2);
  assert.equal(within("100", range), 100);
  for (const typed of ["", "1", "101", "2.5", "-5", "1e1", "ten"]) assert.equal(within(typed, range), undefined);
});
