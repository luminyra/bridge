import type { Dispute, Payment } from "./api.ts";

// moneyOf says where the money of a payment is: kept, refunded, or taken back
// by the customer's bank in disputes that were lost, which are no refunds of
// till's.
export function moneyOf(p: Pick<Payment, "amount" | "amount_refunded" | "currency">, disputes: Pick<Dispute, "status" | "amount" | "currency">[]) {
  const left = p.amount - p.amount_refunded;
  const disputed = disputes.filter((d) => d.status === "lost" && d.currency === p.currency).reduce((n, d) => n + d.amount, 0);
  const lost = Math.min(left, disputed);
  return { kept: left - lost, refunded: p.amount_refunded, lost };
}
