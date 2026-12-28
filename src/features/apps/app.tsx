import { AppMark } from "@luminyra/console/app-mark";
import { StatusPill } from "@luminyra/console/cells";
import { Crumbs } from "@luminyra/console/crumbs";
import { DetailError, DetailHeader, DetailHeaderSkeleton } from "@luminyra/console/detail-header";
import { Copyable } from "@luminyra/console/facts";
import { moreLink } from "@luminyra/console/overview";
import { List, ListItem, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ServiceName } from "@/components/service-name";
import { useApps } from "@/context/apps";
import { type Kept, useKept } from "@/context/keepers";
import { useByName, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { keepers } from "@/lib/keepers";

import { ParleyAccess } from "./registered-access";
import { Choose, type Job, SetUp } from "./set-up";
import { tones } from "./standing";

const route = getRouteApi("/apps/$app");

// AppPage is one app: which services it is set up in, and the way to its
// settings in each.
export function AppPage() {
  const { t } = useTranslation();
  const { app: id } = route.useParams();
  const { config } = useSession();
  const ward = useWard();
  const { list, loading, error } = useApps();
  const lost = useByName("ward")?.error ?? error;
  const services = useKept();
  const [choosing, setChoosing] = useState(false);
  const [job, setJob] = useState<Job>();
  const app = list.find((a) => a.appId === id);
  const crumbs = <Crumbs items={[{ label: t("nav.pages.apps"), to: "/apps" }, { label: app?.name ?? id }]} back={{ label: t("nav.pages.apps"), to: "/apps" }} />;
  if (!app) return <>{crumbs}{loading ? <DetailHeaderSkeleton name={id} /> : <DetailError name={id} error={lost ?? t("apps.unknown")} />}</>;
  // Whoever is the backend of the app that operators sign in to could make
  // anyone an operator, so no service is to have it.
  const own = id === config.client_id;
  const left = own ? [] : services.filter((s) => s.allowed && s.apps && !s.apps[id]);
  return (
    <>
      {crumbs}
      <DetailHeader
        name={app.name}
        avatar={<AppMark id={id} name={app.name} icon={app.iconUrl} />}
        label={t("apps.about")}
        about={own ? t("apps.consoleHint") : undefined}
        facts={[
          [t("apps.id"), <Copyable key="id" value={id} />],
          ...(ward ? [[t("common.created"), <When key="created" value={app.createTime} />] as [string, React.ReactNode]] : []),
        ]}
        actions={ward && <Button variant="outline" size="sm" nativeButton={false} render={<Link to={`/ward/apps/${encodeURIComponent(id)}/sign-in` as "/"} />}>{t("apps.atWard")}</Button>}
      />
      <Section flush title={t("nav.services")} description={t("apps.servicesHint")} action={left.length > 0 && <Button size="sm" variant="outline" onClick={() => setChoosing(true)}><Plus />{t("apps.setUp")}</Button>}>
        <List empty={services.length === 0 && t("apps.noServices")}>
          {services.map((s) => <Row key={s.name} service={s} app={id} />)}
        </List>
      </Section>
      {!own && <ParleyAccess app={id} />}
      {choosing && <Choose services={left} onClose={() => setChoosing(false)} onChoose={(services) => setJob({ app, close: false, services })} />}
      {job && <SetUp job={job} onClose={() => setJob(undefined)} />}
    </>
  );
}

function Row({ service: s, app }: { service: Kept; app: string }) {
  const { t } = useTranslation();
  const standing = s.apps?.[app];
  const { to, search } = keepers[s.name].settings(app);
  const name = t(`services.${s.name}.name`);
  return (
    <ListItem className="min-h-14">
      <ServiceName service={s} />
      <span className="flex items-center gap-4">
        {s.error ? <span className="text-destructive">{s.error.message}</span> : !s.apps ? <Skeleton className="h-5 w-16" /> : <StatusPill tone={standing ? tones[standing] : "off"}>{t(standing ? `apps.standing.${standing}` : "apps.standing.none")}</StatusPill>}
        {standing && <Link to={to as "/"} search={search as never} aria-label={t("apps.settingsOf", { name })} className={moreLink}>{t("apps.settings")}</Link>}
      </span>
    </ListItem>
  );
}
