import assert from "node:assert/strict";
import { test } from "node:test";

import { ownModel } from "./own-model.ts";

const price = { rates: { input_tokens: "3" } };

test("the settings of a model are found whatever the case", () => {
  const own = { name: "GPT-x", price, context_window: 1000 };
  assert.equal(ownModel([{ name: "other" }, own], "gpt-X"), own);
  assert.equal(ownModel([own], "gpt-y"), undefined);
});

test("a price of the provider's preset comes before one of the model anywhere", () => {
  const all = { name: "gpt-x", price };
  const preset = { name: "openai/gpt-x", price };
  assert.equal(ownModel([all, preset], "gpt-x", "openai"), preset);
  assert.equal(ownModel([all, preset], "gpt-x", "azure"), all);
  assert.equal(ownModel([all, preset], "gpt-x"), all);
  const limits = { name: "openai/gpt-x", context_window: 1 };
  assert.equal(ownModel([all, limits], "gpt-x", "openai"), all);
  assert.equal(ownModel([limits], "gpt-x", "openai"), limits);
});
