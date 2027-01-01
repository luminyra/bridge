import type { CurrencyUse } from "@/lib/api";

// The bounds that till checks.
export const maxCurrencies = 200;
export const minDays = 1;
export const maxDays = 31;

// dropped lists the currencies in use that a choice leaves out, each once. An empty
// list is any currency.
export function dropped(uses: CurrencyUse[], before: string[], after: string[]): string[] {
  const takes = (list: string[], c: string) => !list.length || list.includes(c);
  return [...new Set(uses.map((u) => u.currency))].filter((c) => takes(before, c) && !takes(after, c)).sort();
}

// early says whether a run at a time, hh:mm in UTC, comes before the providers
// in China have made the bills of the day.
export const early = (at: string) => at !== "" && at < "02:00";
