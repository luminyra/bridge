import { ErrorAlert } from "@luminyra/console/error-alert";
import { time } from "@luminyra/console/lib/format";
import { moreLink } from "@luminyra/console/overview";
import { List, ListItem, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Spinner } from "@luminyra/console/ui/spinner";
import { When } from "@luminyra/console/when";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Settle } from "./settle";
import { DetailError, DetailHeader, DetailHeaderSkeleton } from "@/components/detail-header";
import { Kinds, Outcome, SettledBy, useKind } from "@/components/reports";
import { Known, UserState } from "@/features/users";
import { nameOf, type ReportCase } from "@/lib/api";
import { caseReportsQuery, reportCaseQuery, settledOfUserQuery, usePages } from "@/lib/queries";

const page = getRouteApi("/apps/$app/reports/$case");

// CaseDetail is one case: who was reported, by whom and for what, what came of
// earlier ones, and the ways to end it.
export function CaseDetail() {
  const { app, case: id } = page.useParams();
  return <OneCase key={`${app}/${id}`} app={app} id={id} />;
}

function OneCase({ app, id }: { app: string; id: string }) {
  const { t } = useTranslation();
  const q = useQuery(reportCaseQuery(app, id));
  if (q.isError) return <DetailError name={t("reports.one")} error={q.error} />;
  if (!q.data) return <DetailHeaderSkeleton />;
  const c = q.data;
  const u = c.user;
  return (
    <>
      <DetailHeader
        name={nameOf(u)}
        status={<Outcome of={c} />}
        description={<Kinds kinds={c.kinds} />}
        actions={!c.settleTime && <Settle app={app} of={c} />}
        label={t("reports.facts")}
        facts={[
          [t("reports.reporters"), <span key="count" className="font-medium tabular-nums">{c.reportCount}</span>],
          [t("users.email"), u.email && <Known value={u.email} verified={u.emailVerified} />],
          [t("reports.account"), <UserState key="state" disabled={u.disabled} />],
          [t("reports.first"), <When key="first" value={c.createTime} />],
          [t("reports.last"), <When key="last" value={c.lastReportTime} />],
          [t("users.registered"), time(u.createTime)],
        ]}
      />
      {c.settleTime && (
        <div className="mb-5">
          <Section title={t("reports.outcome")}>
            <p className="text-sm">
              {t(c.upheld ? "reports.upheldBy" : "reports.dismissedBy")} <SettledBy of={c} /> · <When value={c.settleTime} />
            </p>
            <p className="text-sm [overflow-wrap:anywhere] text-muted-foreground">{c.reason ? t("reports.because", { reason: c.reason }) : t("reports.noReason")}</p>
          </Section>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Said app={app} of={c} />
        <Earlier app={app} of={c} />
      </div>
    </>
  );
}

// Said is who reported the user, for what, and what they wrote.
function Said({ app, of: c }: { app: string; of: ReportCase }) {
  const { t } = useTranslation();
  const kind = useKind();
  const { cursor, error, loading } = usePages(caseReportsQuery(app, c.caseId));
  const reports = cursor.pages.flat();
  return (
    <Section flush title={t("reports.by")} description={t("reports.byHint")}>
      <ErrorAlert error={error} className="m-4 w-auto sm:m-5" />
      {!(error && !reports.length) && (
        <List loading={loading} empty={!reports.length && t("reports.nobody")}>
          {reports.map((r) => (
            <ListItem key={r.reportId} className="items-start py-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link to="/apps/$app/users/$user" params={{ app, user: r.reporter.userId }} className="text-link">{nameOf(r.reporter)}</Link>
                  <span className="font-medium">{kind(r.kind)}</span>
                </span>
                {r.note && <p className="text-pretty [overflow-wrap:anywhere] whitespace-pre-wrap">{r.note}</p>}
              </div>
              <span className="shrink-0"><When value={r.createTime} /></span>
            </ListItem>
          ))}
          {cursor.hasMore && (
            <li className="px-4 py-3 sm:px-5">
              <Button variant="outline" size="sm" disabled={cursor.loading} onClick={() => void cursor.load()}>
                {cursor.loading && <Spinner />}
                {t("reports.more")}
              </Button>
            </li>
          )}
        </List>
      )}
    </Section>
  );
}

// Earlier is what came of the last reports of the same user.
function Earlier({ app, of: c }: { app: string; of: ReportCase }) {
  const { t } = useTranslation();
  const q = useQuery(settledOfUserQuery(app, c.user.userId));
  const others = q.data?.filter((o) => o.caseId !== c.caseId) ?? [];
  return (
    <Section flush title={t("reports.earlier")} action={<Link to="/apps/$app/users/$user" params={{ app, user: c.user.userId }} className={moreLink}>{t("embedded.openAccount")}</Link>}>
      <ErrorAlert error={q.error} className="m-4 w-auto sm:m-5" />
      {!q.error && (
        <List loading={q.isPending} empty={!others.length && t("reports.noneEarlier")}>
          {others.map((o) => (
            <ListItem key={o.caseId}>
              <Link to="/apps/$app/reports/$case" params={{ app, case: o.caseId }} search={{ state: "settled" }} className="text-link"><When value={o.settleTime} /></Link>
              <Outcome of={o} />
            </ListItem>
          ))}
        </List>
      )}
    </Section>
  );
}
