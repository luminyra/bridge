import assert from "node:assert/strict";
import { test } from "node:test";

import { binLabel, cacheShare, durationBins, failures, heat, histogram, inputTokens, strays, top, unsure } from "./insights.ts";

const rec = (created_at: string, extra: Partial<{ status: number; error_kind: string; duration_ms: number }> = {}) => ({
  created_at, status: 200, ...extra,
});

test("heat counts by local weekday from Monday and hour", () => {
  const d = new Date(2026, 11, 14, 9, 30); // a Monday
  const g = heat([rec(d.toISOString()), rec(d.toISOString()), rec("bad")]);
  assert.equal(g.length, 7);
  assert.equal(g[0][9], 2);
  assert.equal(g.flat().reduce((a, b) => a + b, 0), 2);
});

test("histogram bins by upper bound, ignoring zero", () => {
  assert.deepEqual(histogram([0, 500, 501, 90000]), [1, 1, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(binLabel(durationBins, 0), "≤0.5s");
  assert.equal(binLabel(durationBins, durationBins.length - 1), ">60s");
});

test("failures count by kind, busiest first", () => {
  const f = failures([rec("x"), rec("x", { status: 502, error_kind: "upstream" }), rec("x", { status: 429, error_kind: "rate_limit" }), rec("x", { status: 502, error_kind: "upstream" }), rec("x", { status: 500 })]);
  assert.deepEqual(f, [{ kind: "upstream", count: 2 }, { kind: "500", count: 1 }, { kind: "rate_limit", count: 1 }]);
});

test("cache share and top", () => {
  assert.equal(cacheShare(0, 0, 0), undefined);
  assert.equal(cacheShare(75, 25, 0), 0.25);
  assert.equal(cacheShare(25, 25, 50), 0.25);
  const t = top([{ k: "a", value: 5 }, { k: "b", value: 3 }, { k: "c", value: 2 }, { k: "d", value: 1 }], 3, (value) => ({ k: "other", value }));
  assert.deepEqual(t, [{ k: "a", value: 5 }, { k: "b", value: 3 }, { k: "other", value: 3 }]);
});

test("input counts what was written to the cache", () => {
  assert.equal(inputTokens({ input_tokens: 5, cache_read_tokens: 10, cache_write_5m_tokens: 200, cache_write_1h_tokens: 3000, image_input_tokens: 40_000 }), 43_215);
  assert.equal(inputTokens({ input_tokens: 5, cache_read_tokens: 10 }), 15);
});

test("the unsure part of a cost adds up", () => {
  assert.deepEqual(unsure([{ estimated_cost: "0.25", unknown_requests: 2 }, { estimated_cost: "1.5", unknown_requests: 0 }, {}]), { estimated: 1.75, unknown: 2 });
});

test("requests outside the filters are noticed", () => {
  const at = (created_at: string, project_id?: string) => ({ created_at, project_id });
  const days = { from: "2026-12-01", to: "2026-12-03" };
  assert.equal(strays([at("2026-12-01T00:00:00Z"), at("2026-12-02T23:59:59Z", "p")], days), false);
  assert.equal(strays([at("2026-11-30T23:59:59Z")], days), true);
  assert.equal(strays([at("2026-12-03T00:00:00Z")], days), true);
  assert.equal(strays([at("2026-12-02T00:00:00Z", "p")], { ...days, project: "p" }), false);
  assert.equal(strays([at("2026-12-02T00:00:00Z")], { ...days, project: "p" }), true);
});
