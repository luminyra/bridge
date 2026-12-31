import assert from "node:assert/strict";
import { test } from "node:test";

import { targets, targetsOf } from "./targets.ts";

const blank = { type: "model" as const, provider: "", model: "", route: "", priority: "", weight: "" };
const whole = { ...blank, provider: "openai", model: "gpt-x", priority: "2" };

test("a target half filled in is an error where something is missing", () => {
  const wrong = (row: object) => targets.safeParse([whole, { ...blank, ...row }]).error?.issues.map((i) => i.path.join("."));
  assert.deepEqual(wrong({ provider: "zhipu" }), ["1.model"]);
  assert.deepEqual(wrong({ provider: "zhipu", model: " " }), ["1.model"]);
  assert.deepEqual(wrong({ model: "glm-5" }), ["1.provider"]);
  assert.deepEqual(wrong({ weight: "3" }), ["1.provider", "1.model"]);
  assert.deepEqual(wrong({ type: "route" }), ["1.route"]);
});

test("a row left empty is no target", () => {
  assert.deepEqual(targetsOf(targets.parse([whole, blank, { ...blank, type: "route", route: "glm" }])), [
    { provider: "openai", model: "gpt-x", priority: 2, weight: undefined },
    { route: "glm", priority: undefined, weight: undefined },
  ]);
});
