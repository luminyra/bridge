import assert from "node:assert/strict";
import test from "node:test";

import { safeRtcAlias } from "./rtc-node.ts";

test("RTC management addresses never become a displayed node alias", () => {
  assert.equal(safeRtcAlias("rtc-east"), "rtc-east");
  assert.equal(safeRtcAlias("default"), "default");
  for (const address of [
    "https://rtc-east.example.invalid",
    "http://10.0.0.4:7881",
    "wss://rtc-east.example.invalid/ws",
    "rtc east",
    "",
    null,
    42,
  ]) {
    assert.equal(safeRtcAlias(address), undefined);
  }
});
