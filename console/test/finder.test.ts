import assert from "node:assert/strict";
import { test } from "node:test";

import { match } from "../src/lib/finder.ts";

test("match keeps only what contains every word", () => {
  assert.equal(match("", "deep", ["openai", "openai 预设"]), 0);
  assert.ok(match("", "deep", ["deepseek", "deepseek 预设"]) > 0);
  assert.equal(match("", "ali", ["应用与项目", "applications"]), 0);
  assert.ok(match("", "ali", ["alice", "成员"]) > 0);
});

test("match ranks a title that starts with the query first", () => {
  const exact = match("", "gpt", ["gpt"]);
  const prefix = match("", "gpt", ["gpt-5"]);
  const word = match("", "sonnet", ["claude-sonnet-4-5"]);
  const inside = match("", "onnet", ["claude-sonnet-4-5"]);
  assert.ok(exact > prefix && prefix > word && word > inside);
});

test("exact services and apps win over the generic person lookup", () => {
  const fallback = match("host person IAM", "IAM", ["Find user IAM"]);
  const ward = match("host service ward", "IAM", ["Identity & access", "ward", "IAM"]);
  const app = match("host app example", "IAM", ["IAM"]);
  assert.ok(ward > app && app > match("page", "IAM", ["IAM"]) && fallback < match("page", "IAM", ["view IAM users"]));
  assert.ok(fallback > 0);
});

test("a typed payment query is a fallback, even when its only keyword is an exact echo", () => {
  const lookup = match("look up payments IAM", "IAM", ["IAM"]);
  assert.ok(match("host service ward", "IAM", ["Identity & access", "ward", "IAM"]) > lookup);
  assert.ok(match("host app x", "IAM", ["IAM"]) > lookup);
  assert.ok(match("page /", "IAM", ["Manage IAM"]) > lookup);
  assert.ok(lookup > match("host person IAM", "IAM", ["Find user IAM"]));
});
