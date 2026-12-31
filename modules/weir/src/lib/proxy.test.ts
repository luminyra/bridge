import assert from "node:assert/strict";
import { test } from "node:test";

import { maskProxy, needsPassword } from "./proxy.ts";

test("the password of a proxy is masked, and nothing else", () => {
  for (const [url, shown] of [
    ["", ""],
    ["http://proxy:3128", "http://proxy:3128"],
    ["http://user@proxy:3128", "http://user@proxy:3128"],
    ["socks5://user:p%40ss@proxy:1080", "socks5://user:***@proxy:1080"],
    ["http://user:a@b:c@proxy:3128/", "http://user:***@proxy:3128/"],
    ["http://:secret@[::1]:3128", "http://:***@[::1]:3128"],
    ["socks5://user:***@proxy:1080", "socks5://user:***@proxy:1080"],
  ]) assert.equal(maskProxy(url), shown);
});

test("a masked password stands only for the one of the same URL", () => {
  const before = "socks5://user:***@proxy:1080";
  assert.equal(needsPassword(before, before), false);
  assert.equal(needsPassword(` ${before} `, before), false);
  assert.equal(needsPassword("socks5://user:***@other:1080", before), true);
  assert.equal(needsPassword("socks5://user:new@other:1080", before), false);
  assert.equal(needsPassword("http://other:1", before), false);
  assert.equal(needsPassword(before, ""), true);
});
