import assert from "node:assert/strict";
import test from "node:test";
import { messageWeekdays } from "./message-weekdays.ts";

test("message weekday averages use reported complete UTC days, include zeroes and start with Monday", () => {
  const days = [ ["2026-12-06", "4"], ["2026-12-07", "8"], ["2026-12-14", "0"], ["2026-12-21", "3"], ["2026-12-28", "99"], ["2026-12-29", "0"] ].map(([day,count]) => ({ day,count }));
  assert.deepEqual(messageWeekdays(days, "2026-12-29T01:00:00+08:00"), [
    {day:"2026-12-21",average:11 / 3,samples:3}, {day:"2026-12-06",average:4,samples:1},
  ]);
  assert.deepEqual(messageWeekdays(days, "2026-12-01T03:00:00Z"), []);
  assert.deepEqual(messageWeekdays([], ""), []);
});
