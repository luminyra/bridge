import { AppMark } from "@luminyra/console/app-mark";
import { StatusPill } from "@luminyra/console/cells";
import { Crumbs } from "@luminyra/console/crumbs";
import { DetailError, DetailHeader, DetailHeaderSkeleton } from "@luminyra/console/detail-header";
import { nextApp } from "@luminyra/console/lib/host";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Copyable } from "@luminyra/console/facts";
import { MemberAvatar } from "@luminyra/console/member-avatar";
import { moreLink } from "@luminyra/console/overview";
import { Heading } from "@luminyra/console/records";
import { Badge } from "@luminyra/console/ui/badge";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Failure } from "@/components/failure";
import { ServiceName } from "@/components/service-name";
import { useApps } from "@/context/apps";
import { Embedding } from "@/context/embedding";
import { type Shown, useModule, useRenewals, useServices, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { nameOf } from "@/lib/people";
import { type User, user as userOf } from "@/lib/ward-api";

const route = getRouteApi("/people/$app/$user");

// PersonPage is everything the services know of one user of one app: who they
// are, by ward, and a part of each service's own.
export function PersonPage() {
  const { t } = useTranslation();
  const { app, user } = route.useParams();
  const { config } = useSession();
  const ward = useWard();
  const agreed = useAppOfPage(app, user);
  const services = useServices().filter((s) => s.of === "app" && s.standing === "open");
  const q = useQuery({ queryKey: ["person", app, user], queryFn: () => userOf(config, app, user), enabled: !!ward });
  const profile = ward ? q.data : undefined;
  const name = profile ? nameOf(profile) : user;
  if (!agreed) return null;
  return (
    <>
      <Crumbs items={[{ label: t("nav.pages.people"), to: "/people" }, { label: name }]} back={{ label: t("nav.pages.people"), to: "/people" }} />
      {profile ? <Profile app={app} user={profile} /> : q.error ? <DetailError name={user} error={q.error} /> : ward === false ? <Heading className="mb-5 font-mono text-title break-all">{user}</Heading> : <DetailHeaderSkeleton name={user} />}
      <div className="flex flex-col gap-7">
        {services.map((s) => <Part key={s.name} service={s} app={app} user={user} />)}
      </div>
    </>
  );
}

// useAppOfPage picks the app of the person who is opened. When another one is
// picked meanwhile, the page goes on to the same person there, if both apps
// share their users, or back to the search.
function useAppOfPage(app: string, user: string): boolean {
  const { app: picked, list, loading, pick } = useApps();
  const navigate = useNavigate();
  const before = useRef<{ page?: string }>({});
  const known = !loading && list.some((a) => a.appId === app);
  const step = known ? nextApp(app, picked, before.current, !before.current.page) : "same";
  useEffect(() => {
    if (step === "pick") pick(app);
    if (step === "go" && picked) {
      const pool = (id: string) => list.find((a) => a.appId === id)?.poolId;
      if (pool(app) === pool(picked)) void navigate({ to: "/people/$app/$user", params: { app: picked, user }, replace: true });
      else void navigate({ to: "/people" });
    }
    if (known) before.current = { page: app };
  }, [step, app, picked, known]);
  // Every app is no reason to leave the one person.
  return step === "same" || picked === "";
}

function Profile({ app, user: u }: { app: string; user: User }) {
  const { t } = useTranslation();
  const { list } = useApps();
  const of = list.find((a) => a.appId === app);
  const name = nameOf(u);
  const checked = (value: string, verified: boolean) =>
    value && (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="break-all">{value}</span>
        {!verified && <Badge variant="warning">{t("people.unverified")}</Badge>}
      </span>
    );
  return (
    <DetailHeader
      name={name}
      avatar={<MemberAvatar name={name} className="size-12 text-base" />}
      status={<StatusPill tone={u.disabled ? "bad" : "ok"}>{t(u.disabled ? "people.disabled" : "people.active")}</StatusPill>}
      description={of && <span className="flex items-center gap-1.5"><AppMark id={of.appId} name={of.name} icon={of.iconUrl} size="xs" beside />{of.name}</span>}
      label={t("people.profile")}
      factsClassName="lg:grid-cols-3 xl:grid-cols-[1.4fr_1fr_1fr_1fr_1.5fr]"
      facts={[
        [t("people.email"), checked(u.email, u.emailVerified)],
        [t("people.phone"), checked(u.phone, u.phoneVerified)],
        [t("people.username"), u.username],
        [t("common.created"), <When key="since" value={u.createTime} />],
        [t("people.id"), <Copyable key="id" value={u.userId} />],
      ]}
    />
  );
}

// Part is what one service knows of the person, under the service's name.
function Part({ service, app, user }: { service: Shown; app: string; user: string }) {
  const { t } = useTranslation();
  const module = useModule(service);
  const renewals = useRenewals(service.name);
  const Person = module.data?.Person;
  if (module.data && !Person) return null;
  const label = t(`services.${service.name}.name`);
  return (
    // Its sections are the landmarks: one of them may well be called the same.
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-section"><ServiceName service={service} /></h2>
        <Link to={`/${service.name}` as "/"} aria-label={t("home.open", { name: label })} className={moreLink}>{t("embed.open")}</Link>
      </div>
      <Failure>
        {module.error ? (
          <ErrorAlert error={module.error} />
        ) : Person ? (
          <Embedding name={service.name}>
            <Person key={renewals} app={app} user={user} />
          </Embedding>
        ) : (
          <Skeleton className="h-36 rounded-xl" />
        )}
      </Failure>
    </div>
  );
}
