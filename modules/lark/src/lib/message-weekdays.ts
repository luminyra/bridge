import type { DayCount } from "./api";

// Group complete UTC dates by weekday. Zero-message dates count towards the
// average; the date containing the counting watermark is still partial.
export function messageWeekdays(days: DayCount[], countedUntil: string) {
  const end = Date.parse(countedUntil);
  if (!Number.isFinite(end)) return [];
  const until = new Date(end).toISOString().slice(0, 10);
  const buckets = Array.from({ length: 7 }, () => ({ day: "", sum: 0, samples: 0 }));
  for (const { day, count } of days) {
    if (day >= until) continue;
    const weekday = new Date(day + "T00:00:00Z").getUTCDay();
    if (!Number.isFinite(weekday)) continue;
    const bucket = buckets[(weekday + 6) % 7];
    bucket.day = day;
    bucket.sum += Number(count);
    bucket.samples++;
  }
  return buckets.filter(b => b.samples).map(b => ({ day: b.day, average: b.sum / b.samples, samples: b.samples }));
}
