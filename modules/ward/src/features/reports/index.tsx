import { DataTable } from "@luminyra/console/data-table/data-table";
import { Filters } from "@luminyra/console/filters";
import { columns } from "@luminyra/console/lib/table";
import { useFilters } from "@luminyra/console/lib/use-filters";
import { MemberAvatar } from "@luminyra/console/member-avatar";
import { PageHeader } from "@luminyra/console/page-header";
import { Segmented } from "@luminyra/console/segmented";
import { Card } from "@luminyra/console/ui/card";
import { When } from "@luminyra/console/when";
import { getRouteApi, Link } from "@tanstack/react-router";
import { CircleCheck, Inbox } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Kinds, Outcome, SettledBy } from "@/components/reports";
import { UserState } from "@/features/users";
import { ApiError, nameOf, type ReportCase } from "@/lib/api";
import { reportCasesQuery, usePages } from "@/lib/queries";

const page = getRouteApi("/apps/$app/reports");

// Reports lists the users of an app whom others reported, each once with all
// the reports of them, or those that were settled.
export function Reports() {
  const { t } = useTranslation();
  const { app } = page.useParams();
  const search = page.useSearch();
  const { put, clear, key } = useFilters(search);
  const settled = search.state === "settled";
  const list = usePages(reportCasesQuery(app, settled));
  // A ward from before v0.37.0 has no such list.
  const old = list.error instanceof ApiError && list.error.status === 404;
  const col = columns<ReportCase>();
  const cols = col.columns([
    col.display({
      id: "user",
      header: t("reports.who"),
      meta: { className: "sm:max-w-80" },
      cell: ({ row: { original: c } }) => (
        <span className="flex min-w-0 items-center gap-3">
          <MemberAvatar name={nameOf(c.user)} size="sm" />
          <span className="flex min-w-0 flex-col leading-snug">
            <Link to="/apps/$app/reports/$case" params={{ app, case: c.caseId }} search={search} title={nameOf(c.user)} className="text-link truncate font-medium">{nameOf(c.user)}</Link>
            {c.reason && <span className="truncate text-xs text-muted-foreground" title={c.reason}>{t("reports.because", { reason: c.reason })}</span>}
          </span>
        </span>
      ),
    }),
    col.display({ id: "kinds", header: t("reports.for"), cell: ({ row }) => <Kinds kinds={row.original.kinds} className="max-sm:justify-end" /> }),
    col.display({ id: "count", header: t("reports.reporters"), meta: { align: "right" }, cell: ({ row }) => <span className="font-medium tabular-nums">{row.original.reportCount}</span> }),
    ...(settled
      ? [
          col.display({ id: "outcome", header: t("reports.outcome"), cell: ({ row }) => <Outcome of={row.original} /> }),
          col.display({ id: "by", header: t("reports.settledBy"), cell: ({ row }) => <SettledBy of={row.original} /> }),
          col.display({ id: "time", header: t("reports.settledAt"), cell: ({ row }) => <When value={row.original.settleTime} /> }),
        ]
      : [
          col.display({ id: "state", header: t("reports.account"), cell: ({ row }) => <UserState disabled={row.original.user.disabled} /> }),
          col.display({ id: "time", header: t("reports.last"), cell: ({ row }) => <When value={row.original.lastReportTime} ago /> }),
        ]),
  ]);
  return (
    <>
      <PageHeader title={t("nav.pages.reports")} description={t("reports.description")} />
      <Card className="gap-0 py-0">
        <Filters
          active={false}
          onClear={clear}
          quick={<Segmented size="sm" label={t("reports.show")} value={settled ? "settled" : "open"} onChange={(v) => put({ state: v === "settled" ? v : undefined })} items={[{ value: "open", icon: <Inbox />, label: t("reports.open") }, { value: "settled", icon: <CircleCheck />, label: t("reports.settled") }]} />}
        />
        <DataTable key={`${app} ${key}`} columns={cols} rowId={(c) => c.caseId} cursor={list.cursor} loading={list.loading} error={old ? null : list.error} empty={t(old ? "reports.unsupported" : settled ? "reports.noneSettled" : "reports.none")} />
      </Card>
    </>
  );
}
