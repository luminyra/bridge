import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "./api.ts";
import { approval } from "./device.ts";

// run answers the questions in turn, on a clock that only waiting moves.
async function run(answers: (Error | { status?: string })[], until = 60_000) {
  let now = 0;
  let asked = 0;
  const approved = await approval(
    async () => {
      const a = answers[Math.min(asked++, answers.length - 1)];
      if (a instanceof Error) throw a;
      return a;
    },
    5,
    until,
    new AbortController().signal,
    async (ms) => void (now += ms),
    () => now,
  );
  return { approved, asked };
}

const pending = { status: "pending" };

test("an approval is waited for, past answers that did not come through", async () => {
  assert.deepEqual(await run([pending, new TypeError("Failed to fetch"), new ApiError(502, "bad gateway"), {}]), { approved: true, asked: 4 });
});

test("an authorization that runs out ends the wait", async () => {
  assert.deepEqual(await run([pending], 20_000), { approved: false, asked: 4 });
  assert.deepEqual(await run([new TypeError("Failed to fetch")], 20_000), { approved: false, asked: 4 });
});

test("a refusal is final", async () => {
  await assert.rejects(run([pending, new ApiError(400, "declined")]), /declined/);
});
