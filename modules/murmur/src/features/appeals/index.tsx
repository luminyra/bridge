import { DataTable } from "@luminyra/console/data-table/data-table";
import { Filters } from "@luminyra/console/filters";
import { columns } from "@luminyra/console/lib/table";
import { useFilters } from "@luminyra/console/lib/use-filters";
import { PageHeader } from "@luminyra/console/page-header";
import { Segmented } from "@luminyra/console/segmented";
import { Card } from "@luminyra/console/ui/card";
import { When } from "@luminyra/console/when";
import { getRouteApi } from "@tanstack/react-router";
import { CircleCheck, Inbox } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Written } from "@/components/excerpt";
import { AnswerPill } from "@/components/marks";
import { ReportsOff } from "@/components/notices";
import { Operator } from "@/components/operator";
import { Person } from "@/components/person";
import { useApp } from "@/hooks/use-apps";
import { ApiError, type Appeal } from "@/lib/api";
import { appealsQuery, pageSize, usePages } from "@/lib/queries";

const route = getRouteApi("/apps/$app/appeals");

// Appeals is what authors say against takedowns: those that wait for an answer,
// the latest first, or those that were answered.
export function Appeals() {
  const { t } = useTranslation();
  const { app } = route.useParams();
  const search = route.useSearch();
  const { put, clear, active, key } = useFilters(search);
  const { reportsEnabled } = useApp(app);
  const settled = search.state === "settled";
  const list = usePages(appealsQuery(app, { settled: settled ? "true" : undefined }));
  const col = columns<Appeal>();
  const cols = col.columns([
    col.display({
      id: "what",
      header: t("appeals.what"),
      meta: { className: "sm:max-w-96" },
      cell: ({ row: { original: a } }) => <Written app={app} of={a} sub={a.answer && t("appeals.replied", { reply: a.answer.reply })} />,
    }),
    col.display({ id: "reason", header: t("appeals.downFor"), meta: { className: "sm:max-w-xs", wide: true }, cell: ({ row: { original: a } }) => <span className="text-pretty [overflow-wrap:anywhere]">{a.takedown.reason || "—"}</span> }),
    col.display({ id: "author", header: t("common.author"), cell: ({ row }) => <Person app={app} id={row.original.author} /> }),
    ...(settled
      ? [
          col.display({ id: "outcome", header: t("appeals.outcome"), cell: ({ row }) => <AnswerPill answer={row.original.answer} /> }),
          col.display({ id: "who", header: t("appeals.answeredBy"), cell: ({ row: { original: { answer } } }) => answer && <Operator id={answer.actorId} kind="user" /> }),
          col.display({ id: "time", header: t("appeals.answeredAt"), cell: ({ row }) => <When value={row.original.answer?.time} /> }),
        ]
      : [col.display({ id: "time", header: t("appeals.at"), cell: ({ row }) => <When value={row.original.createTime} ago /> })]),
  ]);
  // An older murmur does not know the address.
  const error = list.error instanceof ApiError && list.error.status === 404 ? new Error(t("appeals.unsupported")) : list.error;
  return (
    <>
      <PageHeader title={t("nav.pages.appeals")} description={`${t("appeals.description")} ${t(settled ? "appeals.settledFirst" : "appeals.openFirst")}`} />
      {!reportsEnabled && <ReportsOff app={app} />}
      <Card className="gap-0 py-0">
        <Filters
          active={active}
          onClear={clear}
          quick={<Segmented size="sm" label={t("appeals.show")} value={settled ? "settled" : "open"} onChange={(v) => put({ state: v === "settled" ? v : undefined })} items={[{ value: "open", icon: <Inbox />, label: t("appeals.open") }, { value: "settled", icon: <CircleCheck />, label: t("appeals.settled") }]} />}
        />
        <DataTable error={error} key={key} columns={cols} rowId={(a) => a.id} loading={list.loading} empty={t(settled ? "appeals.noneSettled" : "appeals.allDone")} pageSize={pageSize} cursor={list.cursor} />
      </Card>
    </>
  );
}
