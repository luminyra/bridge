import assert from "node:assert/strict";
import { test } from "node:test";

import { createMemoryHistory } from "@tanstack/react-router";

import { historyUnder, nextApp } from "../src/lib/host.ts";

test("an embedded console hears only of its own addresses", () => {
  const shared = createMemoryHistory({ initialEntries: ["/"] });
  const own = historyUnder(shared, "/till");
  const heard: string[] = [];
  const quiet = own.subscribe(({ location }) => heard.push(location.pathname));
  assert.equal(own.location.pathname, "/till/~");
  shared.push("/till/payments?q=1");
  assert.equal(own.location.search, "?q=1");
  // Neither the host's own pages nor a console whose name begins alike.
  shared.push("/");
  shared.push("/tiller");
  assert.equal(own.location.pathname, "/till/payments");
  own.push("/till");
  assert.equal(shared.location.pathname, "/till");
  quiet();
  own.push("/till/ledger");
  assert.deepEqual(heard, ["/till/payments", "/till"]);
});

test("the page follows the app picked in the host, unless it came to be another's", () => {
  assert.equal(nextApp("a", "a", {}), "same");
  // Another was picked while the page was of a.
  assert.equal(nextApp("a", "b", { page: "a" }), "go");
  assert.equal(nextApp("a", "", { page: "a" }), "go");
  // A link, Back or the address led to a page of a.
  assert.equal(nextApp("a", "b", {}), "pick");
  assert.equal(nextApp("a", "b", { page: "c" }), "pick");
  // A page that names no app.
  assert.equal(nextApp("", "b", { page: "a" }), "go");
  // One that is always of an app cannot show every app.
  assert.equal(nextApp("a", "", { page: "a" }, true), "pick");
  assert.equal(nextApp("a", "b", { page: "a" }, true), "go");
});
