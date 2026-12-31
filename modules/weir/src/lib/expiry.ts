import { toDay } from "./format.ts";

// expiryDay is the day a key expires, in the admin's time.
export const expiryDay = (iso?: string) => (iso ? toDay(new Date(iso)) : "");

// endOf is the end of a day in the admin's time, when a key of that day expires.
export const endOf = (day: string) => new Date(`${day}T23:59:59`).toISOString();

// expiryPatch is the change of a key's expiry, and none while the day is the
// one it has: the key may expire at another time of it.
export function expiryPatch(day: string, before?: string): { expires_at?: string } {
  if (day === expiryDay(before)) return {};
  return { expires_at: day ? endOf(day) : "" };
}
