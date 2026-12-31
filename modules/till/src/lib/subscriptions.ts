import type { Subscription } from "./api.ts";

// endsAtOnce says that canceling a subscription can only end it now: one that
// already ends with its period, or that has none yet, as before its first
// payment, which Stripe gives a period all the same.
export function endsAtOnce(s: Pick<Subscription, "status" | "cancel_at_period_end" | "current_period_end">): boolean {
  return s.status === "incomplete" || s.cancel_at_period_end || !s.current_period_end;
}
