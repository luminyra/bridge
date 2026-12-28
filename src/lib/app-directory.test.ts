import assert from "node:assert/strict";
import test from "node:test";
import { consoleClientIds } from "./app-directory.ts";

const config = { issuer: "https://ward.example", client_id: "deck", services: { ward: { server: "/ward" }, till: { server: "/till", client_id: "operator" } } };
test("only built-in and configured login clients are replaced by service entries", () => {
  const builtIn = "77617264-0000-8000-8000-636f6e736f6c";
  const ids = consoleClientIds({ ...config, internal_app_ids: ["lab", "operator"] });
  assert.deepEqual(ids, new Set([builtIn, "deck", "operator"]));
  assert.ok(!ids.has("till"));
  assert.ok(!ids.has("lab"));
});
