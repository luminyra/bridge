import { useTranslation } from "react-i18next";

import type { UsageRow } from "@/lib/api";
import { money } from "@/lib/format";
import { unsure } from "@/lib/insights";

// useCostNote says how much of the cost of some rows is estimated and how many
// requests are missing from it, or nothing when it is exact.
export function useCostNote() {
  const { t } = useTranslation();
  return (rows: UsageRow[]): string | undefined => {
    const { estimated, unknown } = unsure(rows);
    return [estimated > 0 && t("usage.costPartEstimated", { cost: money(estimated) }), unknown > 0 && t("usage.costPartUnknown", { count: unknown })].filter(Boolean).join(" · ") || undefined;
  };
}

// CostNote is the same as a line under the figures.
export function CostNote({ rows }: { rows: UsageRow[] }) {
  const note = useCostNote()(rows);
  return note ? <p className="px-1 text-xs text-muted-foreground">{note}</p> : null;
}
