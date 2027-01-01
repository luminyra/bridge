import { ServiceAppLookup } from "@luminyra/console/app-lookup";
import { DocumentTitle } from "@luminyra/console/console";
import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Module, useHost } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Section } from "@luminyra/console/section";
import { NavGroups } from "@luminyra/console/sidebar";
import { Button } from "@luminyra/console/ui/button";
import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesCombined, MapPin, Megaphone, QrCode, RefreshCw, Settings2, Ticket } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Beacon, type Operator } from "./api";
import { Catalog } from "./catalog";
import { Invitations } from "./invitations";
import { Analysis } from "./funnel";
import { SettingsPage } from "./settings";
import { Workspace, useCatalogError, useText } from "./shared";

let api: Beacon;
function useData() {
  const host = useHost()!,
    app = host.app;
  const operator = useQuery(
    {
      queryKey: ["operator", host.recentScope?.(), app],
      queryFn: ({ signal }) => (!app && host.probe?.<Operator>("/v1/admin/operator")) || api.operator(app, signal),
    },
    api.client,
  );
  const scope = { app_id: app, env: operator.data?.env ?? "" };
  const allowed = !!app && !!scope.env && operator.data?.apps.includes(app);
  const summary = useQuery({ queryKey: ["beacon", scope, "summary"], queryFn: ({ signal }) => api.summary(scope, signal), enabled: !!allowed }, api.client);
  const summaryError = useCatalogError(summary.error);
  return {
    scope,
    operator,
    summary: allowed ? summary.data : undefined,
    loading: operator.isLoading || summary.isLoading,
    error: operator.error || (allowed ? summaryError : null),
  };
}
function Home() {
  const t = useText();
  const { scope, operator, summary, loading, error } = useData();
  return (
    <HomeBody
      loading={loading}
      error={error}
      count={0}
      done={scope.app_id ? t("管理推广与转化", "Manage campaigns and conversions") : t("选择应用查看推广活动", "Choose an app to view campaigns")}
      figures={
        summary
          ? [
              { label: t("活动", "Campaigns"), value: summary.campaigns },
              { label: t("点位", "Placements"), value: summary.placements },
              { label: t("链接", "Links"), value: summary.links },
            ]
          : [{ label: t("已接入应用", "Connected apps"), value: operator.data?.apps.length ?? 0 }]
      }
    />
  );
}
function ChooseApp({ ids, denied = false }: { ids?: string[]; denied?: boolean }) {
  const t = useText(), host = useHost()!;
  // A scoped probe may be refused. Only the unscoped operator reply can name
  // the other apps available to this identity.
  const operator = useQuery({ queryKey: ["operator", host.recentScope?.(), ""], enabled: ids === undefined,
    queryFn: ({ signal }) => host.probe?.<Operator>("/v1/admin/operator") ?? api.operator("", signal),
  }, api.client);
  const choices = ids ?? (operator.error ? [] : operator.data?.apps) ?? [];
  return <Section title={t("选择应用", "Choose an app")} description={denied
    ? t("当前应用未开通或无权访问，请切换应用。", "Unavailable for this app. Choose another app.")
    : t("每个应用独立管理推广资源和转化数据。", "Campaigns and conversions are kept separate for each app.")}>
    {choices.length ? <ServiceAppLookup ids={choices} value="" onChange={id => host.pickApp(id)} aria-label={t("选择应用", "Choose an app")} />
      : operator.error ? <ErrorAlert error={operator.error} />
      : <p role="status">{ids === undefined && operator.isPending ? t("正在加载…", "Loading…") : t("没有可访问的应用。", "No accessible apps.")}</p>}
  </Section>;
}
function View() {
  const t = useText(),
    host = useHost()!;
  const path = useSyncExternalStore(host.history.subscribe, () => host.history.location.pathname);
  const { scope, operator, summary, loading, error } = useData();
  const pages = [
    { slug: "", label: t("推广活动", "Campaigns"), icon: Megaphone },
    { slug: "sources", label: t("渠道与点位", "Channels & placements"), icon: MapPin },
    { slug: "links", label: t("链接与二维码", "Links & QR codes"), icon: QrCode },
    { slug: "invitations", label: t("注册邀请码", "Invitation codes"), icon: Ticket },
    { slug: "funnel", label: t("转化分析", "Conversions"), icon: ChartNoAxesCombined },
    { slug: "settings", label: t("推广设置", "Settings"), icon: Settings2 },
  ].map((page) => ({ ...page, to: host.base + (page.slug ? "/" + page.slug : "") }));
  const current = pages.find((page) => page.to === path.replace(/\/$/, "")) ?? pages[0];
  const title = current.label;
  return (
    <>
      <DocumentTitle>{title}</DocumentTitle>
      <Crumbs items={[{ label: t("增长与运营", "Beacon") }, { label: title }]} />
      {host.panel && createPortal(<NavGroups groups={[{ items: pages.map((page) => ({ ...page, active: page === current })) }]} />, host.panel)}
      <div className="grid min-w-0 gap-5 text-sm">
        <header className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold sm:text-2xl">{title}</h1>
          <span className="text-muted-foreground">{scope.env}</span>
          <Button className="ml-auto" size="sm" variant="outline" disabled={loading} onClick={() => void api.refresh()}>
            <RefreshCw />
            {t("刷新", "Refresh")}
          </Button>
        </header>
        {/* What was read before stays when reading it again fails: a page may
            hold unsaved input, or codes that are shown once. */}
        {summary && operator.data && <ErrorAlert error={error} />}
        {summary && operator.data ? (
          <Workspace
            key={JSON.stringify([scope, current.slug])}
            value={{
              scope,
              api,
              summary,
              destinations: operator.data.destinations ?? [],
              events: operator.data.events ?? [],
              attribution: operator.data.attribution ?? "last",
            }}
          >
            {current.slug === "sources" ? (
              <>
                <Catalog kind="channels" />
                <Catalog kind="placements" />
              </>
            ) : current.slug === "links" ? (
              <Catalog kind="links" />
            ) : current.slug === "invitations" ? (
              <Invitations />
            ) : current.slug === "funnel" ? (
              <Analysis />
            ) : current.slug === "settings" ? (
              <SettingsPage />
            ) : (
              <Catalog kind="campaigns" />
            )}
          </Workspace>
        ) : error ? (
          (operator.error as { status?: number })?.status === 403 ? (
            <ChooseApp denied />
          ) : (
            <ErrorAlert error={error} />
          )
        ) : loading ? (
          <p role="status">{t("正在加载…", "Loading…")}</p>
        ) : !scope.app_id ? (
          <ChooseApp ids={operator.data?.apps} />
        ) : (
          <ChooseApp denied ids={operator.data?.apps} />
        )}
      </div>
    </>
  );
}
export default {
  name: "beacon",
  async connect(connection) {
    api = new Beacon(connection);
  },
  Home,
  View,
  async apps() {
    return (await api.operator("")).apps.map((id) => ({ id, name: id }));
  },
  refresh: () => api.refresh(),
} satisfies Module;
