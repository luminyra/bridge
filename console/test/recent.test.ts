import assert from "node:assert/strict";
import { test } from "node:test";

import { type Place, remember, removeLegacyHistory } from "../src/lib/recent.ts";

test("the places opened last come first, once each, five at most", () => {
  let places: Place[] = [];
  for (const n of [1, 2, 3, 4, 5, 6, 3]) places = remember(places, { title: `Page ${n}`, path: `/p/${n}` });
  assert.deepEqual(places.map((p) => p.path), ["/p/3", "/p/6", "/p/5", "/p/4", "/p/2"]);
});

test("one page searched differently is two places", () => {
  const first = remember([], { title: "A", path: "/keys", search: { member: "a" } });
  const second = remember(first, { title: "B", path: "/keys", search: { member: "b" } });
  assert.equal(first.length, 1);
  assert.equal(second.length, 2);
});

test("migration drops old records without reading them, even for disabled services", () => {
  const removed: string[] = [];
  Object.assign(globalThis, { localStorage: { removeItem: (k: string) => removed.push(k) } });
  removeLegacyHistory(["ward", "bell"]);
  assert.deepEqual(removed, ["ward.recent", "bell.recent"]);
  Object.assign(globalThis, { localStorage: { removeItem: () => { throw new Error("blocked"); } } });
  assert.doesNotThrow(() => removeLegacyHistory(["deck"]));
});
