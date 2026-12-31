import assert from "node:assert/strict";
import { test } from "node:test";

import { moneyOf } from "./payment-money.ts";

const payment = { amount: 4890, amount_refunded: 1200, currency: "USD" };
const dispute = (status: string, amount: number, currency = "USD") => ({ status, amount, currency });

test("what a lost dispute took back is not kept", () => {
  assert.deepEqual(moneyOf(payment, []), { kept: 3690, refunded: 1200, lost: 0 });
  assert.deepEqual(moneyOf(payment, [dispute("lost", 1000)]), { kept: 2690, refunded: 1200, lost: 1000 });
  assert.deepEqual(moneyOf(payment, [dispute("won", 1000), dispute("under_review", 1000)]), { kept: 3690, refunded: 1200, lost: 0 });
});

test("no more is lost than was left", () => {
  assert.deepEqual(moneyOf(payment, [dispute("lost", 4890)]), { kept: 0, refunded: 1200, lost: 3690 });
});
