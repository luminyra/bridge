import assert from "node:assert/strict";
import test from "node:test";
import { runBatch } from "./batch.ts";

test("batch caps concurrency, reports individual failures and continues", async () => {
  let active = 0, peak = 0;
  const results = new Map<number, string | undefined>();
  const items = Array.from({ length: 20 }, (_, i) => i);
  await runBatch(items, new AbortController().signal, async id => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    if (id === 2) throw new Error("full");
  }, (id, error) => results.set(id, error));
  assert.equal(peak, 4);
  assert.equal(results.size, items.length);
  assert.equal(results.get(2), "full");
  assert.equal(results.get(19), undefined);
});

test("cancelling dispatch drains only in-flight requests", async () => {
  const control = new AbortController();
  const finished: number[] = [];
  await runBatch([1, 2, 3, 4, 5, 6], control.signal, async () => {
    await Promise.resolve();
    control.abort();
  }, id => finished.push(id));
  assert.deepEqual(finished, [1, 2, 3, 4]);
});
