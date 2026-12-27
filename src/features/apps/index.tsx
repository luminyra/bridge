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
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { type Kept, useKept } from "@/context/keepers";
import { useByName, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import type { App } from "@/lib/ward-api";

import { NewApp } from "./new-app";
import { tones } from "./standing";

// AppsPage is every app of ward, and which services each is set up in.
export function AppsPage() {
  const { t } = useTranslation();
  const { config } = useSession();
  const ward = useWard();
  const { list, loading, error } = useApps();
  const separate = useByName("ward")?.standing === "apart";
  const services = useKept();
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
      <PageHeader title={t("nav.pages.apps")} description={t("apps.description")} actions={ward && <NewApp apps={list} />} />
      {separate && <Link className="mb-4 inline-block text-sm underline" to={"/ward" as "/"}>{t("services.apart", { name: t("services.ward.name") })}</Link>}
      {error && list.length > 0 && <ErrorAlert error={error} className="mb-4" />}
      {services.filter((s) => s.error).map((s) => <ErrorAlert key={s.name} error={t("apps.unread", { name: t(`services.${s.name}.name`), reason: s.error!.message })} className="mb-4" />)}
      <Card className="overflow-hidden py-0">
        <DataTable columns={cols} rowId={(a) => a.appId} data={list} loading={loading} error={list.length > 0 ? null : error} empty={t(separate ? "services.apartHint" : "apps.none")} />
      </Card>
    </>
  );
}

function SetUpIn({ app, services }: { app: string; services: Kept[] }) {
  const { t } = useTranslation();
  if (services.some((s) => !s.apps && !s.error)) return <Skeleton className="h-5 w-40" />;
  const here = services.filter((s) => s.apps?.[app]);
  if (!here.length) return <span className="text-muted-foreground">{t("apps.nowhere")}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {here.map((s) => {
        const standing = s.apps![app];
        const name = t(`services.${s.name}.name`);
        return <StatusPill key={s.name} tone={tones[standing]}>{standing === "on" ? name : t("apps.standingOf", { name, standing: t(`apps.standing.${standing}`) })}</StatusPill>;
      })}
    </span>
  );
}
