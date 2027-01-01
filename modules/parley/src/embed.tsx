import { ServiceAppLookup } from "@luminyra/console/app-lookup";
import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Module, useHost } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { PageHeader } from "@luminyra/console/page-header";
import { Figure, Figures, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { mutations } from "@luminyra/console/lib/cache";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { CalendarDays, Cable, Clock, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { serviceClient, type Api } from "@/lib/service-client";

import { Rooms } from "./rooms";
import { RoomLimits } from "./settings";

type Operator = { apps: string[] };
type Overview = {
  usage: {
    day: string;
    sessionsCreated: number;
    observedConnections: number;
    observedParticipantSeconds: number;
  };
  maxOpen: number;
  openSessions: number;
};
let api: Api, cache: QueryClient;
const operatorPath = "/v1/admin/operator";
function useOperator() {
  const host = useHost()!,
    app = host.app,
    scope = host.recentScope?.();
  const operator = useQuery(
    {
      queryKey: ["operator", scope],
      queryFn: () => host.probe?.<Operator>(operatorPath) ?? api<Operator>(operatorPath),
    },
    cache,
  );
  return { host, scope, app, operator };
}
function useMeetings() {
  const { t } = useTranslation();
  const { host, scope, app, operator } = useOperator();
  const allowed = !!app && !operator.error && !!operator.data?.apps.includes(app);
  const overview = useQuery(
    {
      queryKey: ["overview", scope, app],
      enabled: allowed,
      queryFn: () => api<Overview>("/v1/admin/overview?" + new URLSearchParams({ app_id: app })),
    },
    cache,
  );
  const data = allowed && !overview.error ? overview.data : undefined;
  const figures = data
    ? [
        { label: t("meetings.created"), value: data.usage.sessionsCreated },
        { label: t("meetings.connections"), value: data.usage.observedConnections },
        { label: t("meetings.seconds"), value: data.usage.observedParticipantSeconds },
      ]
    : [];
  return {
    host,
    t,
    scope,
    apps: !operator.error ? (operator.data?.apps ?? []) : [],
    figures,
    data,
    loading: operator.isLoading || overview.isLoading,
    error: operator.error ?? (allowed ? overview.error : null),
  };
}
function Home() {
  const { figures, apps, data, host, loading, error, t } = useMeetings();
  return (
    <HomeBody
      loading={loading}
      error={error}
      count={0}
      done={t(data ? "meetings.today" : host.app ? "meetings.denied" : "meetings.choose")}
      figures={data ? figures : [{ label: t("meetings.apps"), value: apps.length }]}
    />
  );
}
function View() {
  const { figures, data, loading, error, host, apps, t, scope } = useMeetings();
  const title = t("services.parley.name");
  return (
    <>
      <Crumbs items={[{ label: t("nav.groups.apps") }, { label: title }]} />
      <PageHeader
        title={title}
        description={t("services.parley.about")}
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void cache.invalidateQueries()}
          >
            <RefreshCw />
            {t("meetings.refresh")}
          </Button>
        }
      />
      {error ? (
        <ErrorAlert error={error} />
      ) : loading ? (
        <p role="status">{t("common.loading")}</p>
      ) : !data ? (
        <Section title={t("meetings.choose")} description={host.app ? t("meetings.denied") : undefined}>
          {apps.length ? (
            <ServiceAppLookup
              ids={apps}
              value=""
              onChange={(id) => host.pickApp(id)}
              aria-label={t("appLookup.choose")}
            />
          ) : (
            <p>{t("meetings.denied")}</p>
          )}
        </Section>
      ) : (
        <div className="grid min-w-0 gap-5">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
            <Figures columns={3}>
              {figures.map((f, i) => (
                <Figure
                  key={f.label}
                  {...f}
                  icon={[CalendarDays, Cable, Clock][i]}
                  sub={data.usage.day + " UTC"}
                />
              ))}
            </Figures>
            <RoomQuota open={data.openSessions} limit={data.maxOpen} />
          </div>
          <Rooms
            key={JSON.stringify([scope, host.app])}
            app={host.app}
            scope={scope}
            cache={cache}
            api={api}
          />
          <RoomLimits key={JSON.stringify(["limits", scope, host.app])} app={host.app} scope={scope} cache={cache} api={api} />
        </div>
      )}
    </>
  );
}
function RoomQuota({ open, limit }: { open: number; limit: number }) {
  const { t } = useTranslation();
  const known = Number.isSafeInteger(open) && open >= 0 && Number.isSafeInteger(limit) && limit > 0;
  return <section className="grid content-center gap-2 rounded-xl border bg-card px-4 py-3 sm:px-5" aria-label={t("meetings.quota")}>
    <h2 className="text-sm font-medium">{t("meetings.quota")}</h2>
    {known ? <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <p className="text-sm tabular-nums text-muted-foreground"><strong className="text-2xl font-semibold text-foreground">{open}</strong> / {limit}</p>
        <p className="text-xs tabular-nums">{open > limit ? t("meetings.overLimit", { n: open - limit }) : t("meetings.roomSlots", { n: limit - open })}</p>
      </div>
      <div role="meter" aria-label={t("meetings.quota")} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(open, limit)} aria-valuetext={open + " / " + limit} className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={"h-full rounded-full " + (open >= limit ? "bg-warning" : "bg-chart-1")} style={{ width: Math.min(open / limit, 1) * 100 + "%" }} />
      </div>
      <p className="text-xs text-muted-foreground">{t("meetings.quotaHint")}</p>
    </> : <p className="text-sm text-muted-foreground">{t("meetings.unknownQuota")}</p>}
  </section>;
}
function Person({ app, user }: { app: string; user: string }) {
  const { scope, operator } = useOperator();
  const { t } = useTranslation();
  if (operator.error) return <ErrorAlert error={operator.error} />;
  if (!operator.data) return <p role="status">{t("common.loading")}</p>;
  if (!operator.data.apps.includes(app)) return <p>{t("meetings.denied")}</p>;
  return <Rooms key={JSON.stringify([scope, app, user])} {...{ scope, app, user, cache, api }} />;
}
export default {
  name: "parley",
  Home,
  View,
  Person,
  async connect(connection) {
    api = serviceClient(connection);
    cache = new QueryClient({ defaultOptions: { queries: { staleTime: 10000, retry: false }, mutations } });
  },
  async apps() {
    return (await api<Operator>(operatorPath)).apps.map((id) => ({ id, name: id }));
  },
  refresh: () => cache.invalidateQueries(),
} satisfies Module;
