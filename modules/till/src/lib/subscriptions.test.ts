import assert from "node:assert/strict";
import { test } from "node:test";

import { endsAtOnce } from "./subscriptions.ts";

test("only a subscription that was paid and goes on can end with its period", () => {
  const s = { status: "active", cancel_at_period_end: false, current_period_end: "2026-12-31T00:00:00Z" };
  assert.equal(endsAtOnce(s), false);
  assert.equal(endsAtOnce({ ...s, status: "past_due" }), false);
  assert.equal(endsAtOnce({ ...s, status: "incomplete" }), true);
  assert.equal(endsAtOnce({ ...s, cancel_at_period_end: true }), true);
  assert.equal(endsAtOnce({ ...s, current_period_end: undefined }), true);
});
