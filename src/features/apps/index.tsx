import { AppAudienceSwitch } from "@luminyra/console/app-audience";
import { AppMark } from "@luminyra/console/app-mark";
import { StatusPill, TitleCell } from "@luminyra/console/cells";
import { DataTable } from "@luminyra/console/data-table/data-table";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { columns } from "@luminyra/console/lib/table";
import { PageHeader } from "@luminyra/console/page-header";
import { Badge } from "@luminyra/console/ui/badge";
import { Card } from "@luminyra/console/ui/card";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { Input } from "@luminyra/console/ui/input";
import { Button } from "@luminyra/console/ui/button";
import { Search } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { type Kept, useKept } from "@/context/keepers";
import { useByName, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { matchingApps } from "@/lib/app-search";
import type { App } from "@/lib/ward-api";

import { ServiceSetupPicker } from "./service-setup-picker";
import { ServiceDirectory } from "@/features/directory/service-directory";
import { NewApp } from "./new-app";
import { tones } from "./standing";

// AppsPage is every app of ward, and which services each is set up in.
export function AppsPage() {
  const { t } = useTranslation();
  const { config } = useSession();
  const ward = useWard();
  const { list, isInternal, visible, registrations, audience, setAudience, loading, error } = useApps();
  const separate = useByName("ward")?.standing === "apart";
  const services = useKept();
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const internal = audience === "internal";
  const businessApps = loading || (ward && error) ? [] : list.filter(app => !isInternal(app.appId));
  const matches = matchingApps(registrations, query);
  const searchLabel = t(internal ? "apps.searchInternal" : "apps.searchBy");
  const empty = !list.length && separate ? "services.apartHint"
    : !visible.length ? audience === "internal" ? "appAudience.noInternal" : "appAudience.noExternal"
    : "common.noMatches";
  const col = columns<App>();
  const cols = col.columns([
    col.accessor("name", {
      header: t("people.app"),
      cell: ({ row: { original: a } }) => (
        <Link to="/apps/$app" params={{ app: a.appId }} className="group block max-w-80 rounded-sm outline-ring focus-visible:outline-2">
          <TitleCell
            mark={<AppMark id={a.appId} name={a.name} icon={a.iconUrl} size="sm" beside />}
            title={<span className="flex items-center gap-2"><span className="truncate group-hover:text-brand-ink">{a.name}</span>{a.appId === config.client_id && <Badge variant="outline">{t("apps.console")}</Badge>}</span>}
            sub={<span className="font-mono" title={a.appId}>{a.appId}</span>}
          />
        </Link>
      ),
    }),
    col.display({ id: "services", header: t("nav.services"), cell: ({ row: { original: a } }) => <SetUpIn app={a.appId} services={services} /> }),
    ...(ward ? [col.accessor("createTime", { header: t("common.created"), meta: { className: "max-sm:hidden" }, cell: ({ getValue }) => <When value={getValue()} ago /> })] : []),
  ]);
  return (
    <>
      <PageHeader title={t("nav.pages.apps")} description={t(internal ? "apps.launchHint" : "apps.description")} actions={!internal && ward && <NewApp apps={list} visibleApps={visible} />} />
      {!internal && separate && <Link className="mb-4 inline-block text-sm underline" to={"/ward" as "/"}>{t("services.apart", { name: t("services.ward.name") })}</Link>}
      {!internal && error && list.length > 0 && <ErrorAlert error={error} className="mb-4" />}
      {!internal && services.filter((s) => s.error).map((s) => <ErrorAlert key={s.name} error={t("apps.unread", { name: t(`services.${s.name}.name`), reason: s.error!.message })} className="mb-4" />)}
      <Card className="overflow-hidden py-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5">
          <AppAudienceSwitch value={audience} onChange={(next) => { setAudience(next); setQuery(""); }} />
          <div role="search" className="flex min-w-0 flex-1 basis-56 items-center gap-2">
            <div className="relative w-full sm:max-w-sm">
              <Search aria-hidden className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input ref={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={searchLabel} placeholder={searchLabel} className="h-8 ps-8" />
            </div>
            {query && <Button size="sm" variant="quiet" onClick={() => { setQuery(""); input.current?.focus(); }}>{t("filters.clear")}</Button>}
          </div>
        </div>
        {internal ? (
          <div className="px-4 pb-2 sm:px-5">
            <section aria-label={t("apps.serviceConsoles")}>
              <h2 className="mb-1 font-semibold">{t("apps.serviceConsoles")}</h2>
              <ServiceDirectory query={query} action={service => <ServiceSetupPicker service={service} apps={businessApps} keepers={services} />} />
            </section>
            {error && <ErrorAlert error={error} className="mb-3" />}
            {matches.length > 0 && <section aria-label={t("apps.internalRegistrations")} className="mb-4">
              <h2 className="mb-2 font-semibold">{t("apps.internalRegistrations")}</h2>
              <ul className="divide-y rounded-xl border">{matches.map(a => <li key={a.appId}>
                <Link to="/apps/$app" params={{ app: a.appId }} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-muted/40 focus-visible:outline-ring">
                  <AppMark id={a.appId} name={a.name} icon={a.iconUrl} size="sm" beside />
                  <span className="min-w-0"><strong>{a.name}</strong><small className="block truncate font-mono text-muted-foreground">{a.appId}</small></span>
                </Link>
              </li>)}</ul>
            </section>}
          </div>
        ) : <DataTable key={[audience, query.trim().toLowerCase()].join(":")} columns={cols} rowId={(a) => a.appId} data={matches} loading={loading} error={list.length > 0 ? null : error} empty={t(empty)} />}
      </Card>
    </>
  );
}

function SetUpIn({ app, services }: { app: string; services: Kept[] }) {
  const { t } = useTranslation();
  const here = services.filter((s) => s.apps?.[app]);
  const unread = services.some((s) => s.error);
  if (!here.length && !unread && services.some((s) => !s.apps)) return <Skeleton className="h-5 w-40" />;
  if (!here.length && !unread) return <span className="text-muted-foreground">{t("apps.nowhere")}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {here.map((s) => {
        const standing = s.apps![app];
        const name = t(`services.${s.name}.name`);
        return <StatusPill key={s.name} tone={tones[standing]}>{standing === "on" ? name : t("apps.standingOf", { name, standing: t(`apps.standing.${standing}`) })}</StatusPill>;
      })}
      {unread && <StatusPill tone="warn">{t("apps.serviceUnread")}</StatusPill>}
    </span>
  );
}
