import { localeOf } from "@luminyra/console/lib/format";
import { useTranslation } from "react-i18next";

import type { DayCount } from "@/lib/api";
import { messageWeekdays } from "@/lib/message-weekdays";

export function Weekdays({ days, countedUntil }: { days: DayCount[]; countedUntil: string }) {
  const { t } = useTranslation();
  const rows = messageWeekdays(days, countedUntil);
  const peak = Math.max(0, ...rows.map(r => r.average));
  const weekday = new Intl.DateTimeFormat(localeOf(), { weekday: "short", timeZone: "UTC" });
  const number = new Intl.NumberFormat(localeOf(), { maximumFractionDigits: 1 });
  if (!rows.length) return <p className="text-sm text-muted-foreground">{t("overview.noCompleteDays")}</p>;
  return <div>
    <p className="mb-4 text-sm text-pretty text-muted-foreground">{t("overview.weekdayHint")}</p>
    <ul aria-label={t("overview.byWeekday")} className="grid gap-2.5 text-sm tabular-nums">
      {rows.map(row => <li key={row.day} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-2 sm:grid-cols-[4rem_minmax(0,1fr)_auto]">
        <span>{weekday.format(new Date(row.day + "T00:00:00Z"))}</span>
        <span aria-hidden className="h-2.5 overflow-hidden rounded-sm bg-muted"><span className="block h-full rounded-sm bg-chart-1" style={{ width: (peak ? row.average / peak * 100 : 0) + "%" }} /></span>
        <span className="text-end"><b className="font-medium">{number.format(row.average)}</b><span className="ml-2 text-xs text-muted-foreground">{t("overview.daySamples", {count:row.samples})}</span></span>
      </li>)}
    </ul>
  </div>;
}
