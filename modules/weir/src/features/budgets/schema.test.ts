import assert from "node:assert/strict";
import { test } from "node:test";

import { limitsOf, schema } from "./schema.ts";

const month = { window: "month", duration: "", max: "400" };

test("a limit without an amount is an error, not a limit taken away", () => {
  for (const max of ["", "  "]) {
    const r = schema.safeParse({ fresh: false, who: "member:m", limits: [{ window: "day", duration: "", max }, month] });
    assert.deepEqual(r.error?.issues.map((i) => i.path.join(".")), ["limits.0.max"]);
  }
});

test("limits keep their windows and amounts", () => {
  const v = schema.parse({ fresh: false, who: "member:m", limits: [month, { window: "custom", duration: " 12h ", max: "0.5" }] });
  assert.deepEqual(limitsOf(v), [{ window: "month", max: "400" }, { window: "12h", max: "0.5" }]);
});
