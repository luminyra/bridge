import { AppMark } from "@luminyra/console/app-mark";
import { StatusPill, type Tone } from "@luminyra/console/cells";
import { Crumbs } from "@luminyra/console/crumbs";
import { DetailError, DetailHeader, DetailHeaderSkeleton } from "@luminyra/console/detail-header";
import { Copyable } from "@luminyra/console/facts";
import { moreLink } from "@luminyra/console/overview";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { Toggle } from "@luminyra/console/ui/toggle";
import { When } from "@luminyra/console/when";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Info, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ServiceName } from "@/components/service-name";
import { useApps } from "@/context/apps";
import { type Kept, useKept } from "@/context/keepers";
import { useByName, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { isEnrollmentService } from "@/lib/enrollment";
import { keepers } from "@/lib/keepers";

import { BeaconAccess } from "./beacon-access";
import { ParleyAccess, BerthAccess } from "./registered-access";
import { WeirAccess } from "./weir-access";
import { Choose, type Job, SetUp } from "./set-up";
import { RepairCredential, useCredentials } from "./credentials";

const route = getRouteApi("/apps/$app");

// AppPage is one app: which services it is set up in, and the way to its
// settings in each.
export function AppPage() {
  const { t } = useTranslation();
  const { app: id } = route.useParams();
  const { setup } = route.useSearch();
  const navigate = route.useNavigate();
  const { config } = useSession();
  const ward = useWard();
  const { list, loading, error, pick, isInternal } = useApps();
  const lost = useByName("ward")?.error ?? error;
  const services = useKept();
  const [choosing, setChoosing] = useState<Kept["name"] | "all" | null>(null);
  const [filter, setFilter] = useState<"allServices" | "enrolled" | "none">("allServices");
  const [job, setJob] = useState<Job>();
  const app = list.find((a) => a.appId === id);
  const knownId = app?.appId;
  const credentials = useCredentials(services, knownId);
  useEffect(() => {
    if (knownId) pick(knownId);
  }, [knownId, pick]);
  useEffect(() => {
    if (knownId && (setup === "weir" || isEnrollmentService(setup))) document.getElementById(setup + "-app-access")?.scrollIntoView({ block: "center" });
  }, [knownId, setup]);
  const crumbs = (
    <Crumbs items={[{ label: t("nav.pages.apps"), to: "/apps" }, { label: app?.name ?? id }]} back={{ label: t("nav.pages.apps"), to: "/apps" }} />
  );
  if (!app)
    return (
      <>
        {crumbs}
        {loading ? <DetailHeaderSkeleton name={id} /> : <DetailError name={id} error={lost ?? t("apps.unknown")} />}
      </>
    );
  // Whoever is the backend of the app that operators sign in to could make
  // anyone an operator, so no service is to have it.
  const own = id === config.client_id;
  const sharedWith = list.filter((other) => other.poolId === app.poolId && other.appId !== id);
  const left = own ? [] : services.filter((s) => s.allowed && s.apps && !s.apps[id]);
  const requested = setup && setup !== "weir" ? services.find(s => s.name === setup) : undefined;
  const choice = choosing ?? (!job && requested && left.includes(requested) ? requested.name : null);
  const closeChoice = () => {
    setChoosing(null);
    if (setup) void navigate({ to: "/apps/$app", params: { app: id }, search: {}, replace: true, resetScroll: false });
  };
  const status = (s: Kept): RowState => !s.apps ? "unread" : s.apps[id] === "on" ? credentials[s.name]?.state ?? "checking" : s.apps[id] ?? "none";
  const counts = new Map<RowState, number>();
  for (const s of services) { const state = status(s); counts.set(state, (counts.get(state) ?? 0) + 1); }
  const enrolled = services.filter((s) => s.apps?.[id]).length;
  const summary = (Object.keys(tones) as RowState[]).filter((k) => counts.has(k));
  const shown = services.filter((s) => filter === "allServices" || (s.apps && !s.error && (filter === "enrolled" ? !!s.apps[id] : !s.apps[id])));
  const attention = services.filter((s) => s.error || ["missing", "invalid", "unknown", "broken"].includes(status(s))).length;
  const checking = services.some((s) => !s.error && ["unread", "checking"].includes(status(s)));
  const groups = serviceGroups.map((group) => ({ ...group, services: shown.filter((s) => group.names.some((name) => name === s.name)) })).filter((group) => group.services.length);
  const groupedNames = new Set(groups.flatMap((group) => group.services.map((s) => s.name)));
  const otherServices = shown.filter((s) => !groupedNames.has(s.name));
  return (
    <>
      {crumbs}
      <DetailHeader
        name={app.name}
        avatar={<AppMark id={id} name={app.name} icon={app.iconUrl} />}
        label={t("apps.about")}
        about={own ? t("apps.consoleHint") : undefined}
        facts={[
          [t("appAudience.label"), t(isInternal(id) ? "apps.internalApp" : "apps.externalApp")],
          ...(ward && app.poolId ? [[t("appCreation.accounts"), sharedWith.length ? t("apps.shareWith", { name: sharedWith.map((a) => a.name || a.appId).join(t("appCreation.separator")) }) : t("appCreation.own")] as [string, string]] : []),
          [t("apps.id"), <Copyable key="id" value={id} />],
          ...(ward ? [[t("common.created"), <When key="created" value={app.createTime} />] as [string, React.ReactNode]] : []),
        ]}
        actions={
          ward && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" nativeButton={false} render={<Link to={`/ward/apps/${encodeURIComponent(id)}/settings` as "/"} />}>{t("apps.manageIcon")}</Button>
              <Button variant="outline" size="sm" nativeButton={false} render={<Link to={`/ward/apps/${encodeURIComponent(id)}/sign-in` as "/"} />}>
                {t("apps.atWard")}
              </Button>
            </div>
          )
        }
      />
      <div className="deck-app-detail">
        <section className="deck-app-overview deck-surface" aria-labelledby="app-overview-title">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("apps.overview")}</p>
            <h2 className="mt-1 text-section" id="app-overview-title">{t(attention ? "apps.needsAttention" : checking ? "apps.checkingServices" : "apps.healthy")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("apps.serviceSummary", { enrolled, pending: counts.get("none") ?? 0, attention })}
            </p>
          </div>
          <div className="deck-app-overview-stat" aria-label={t("apps.coverage")}>
            <strong>{enrolled}</strong>
            <span>/ {services.length}</span>
            <small>{t("apps.enrolled")}</small>
          </div>
        </section>
        <div className="deck-columns">
          <section className="deck-surface" aria-label={t("apps.enrollment")}>
            <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
              <h2 className="text-section" id="setup-title">
                {t("apps.businessServices")}
              </h2>
              {left.length > 0 && (
                <Button size="sm" onClick={() => setChoosing("all")}>
                  <Plus />
                  {t("apps.setUp")}
                </Button>
              )}
            </div>
            {setup && setup !== "weir" && !isEnrollmentService(setup) && !choice && !job && <p role="status" className="px-4 pb-3 text-sm text-muted-foreground">{
              requested?.apps?.[id] ? t("apps.alreadySetUp", {name:t(`services.${requested.name}.name`)}) : requested && !requested.apps && !requested.error ? t("common.loading") : t("apps.setupUnavailable")
            }</p>}
            <div className="deck-tabs" role="group" aria-label={t("apps.enrollment")}>
              {(["allServices", "enrolled", "none"] as const).map((v) => (
                <Toggle key={v} size="sm" className="h-auto min-w-0 rounded-none px-0.5" pressed={filter === v} onPressedChange={(pressed) => { if (pressed) setFilter(v); }}>
                  {t(v === "none" ? "apps.standing.none" : `apps.${v}`)}{" "}
                  <span>{v === "allServices" ? services.length : v === "enrolled" ? enrolled : counts.get("none") ?? 0}</span>
                </Toggle>
              ))}
            </div>
            <div className="deck-app-row deck-column-labels" aria-hidden="true">
              <div>{t("apps.service")}</div>
              <div>{t("apps.purpose")}</div>
              <div>{t("apps.status")}</div>
              <div>{t("apps.action")}</div>
            </div>
            {shown.length ? (
              <div>
                {groups.map((group) => (
                  <section key={group.key} aria-labelledby={`service-group-${group.key}`}>
                    <h3 className="deck-service-group-heading" id={`service-group-${group.key}`}>{t(`apps.groups.${group.key}`)}</h3>
                    <ul>
                      {group.services.map((s) => (
                        <Row key={id + "/" + s.name} service={s} app={id} state={status(s)} credential={credentials[s.name]} canRepair={!!ward && !own && s.allowed} open={left.includes(s) ? () => setChoosing(s.name) : undefined} />
                      ))}
                    </ul>
                  </section>
                ))}
                {otherServices.length > 0 && (
                  <section aria-labelledby="service-group-other">
                    <h3 className="deck-service-group-heading" id="service-group-other">{t("apps.groups.other")}</h3>
                    <ul>
                      {otherServices.map((s) => (
                        <Row key={id + "/" + s.name} service={s} app={id} state={status(s)} credential={credentials[s.name]} canRepair={!!ward && !own && s.allowed} open={left.includes(s) ? () => setChoosing(s.name) : undefined} />
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            ) : (
              <p role="status" className="p-5 text-sm text-muted-foreground">
                {t(services.length ? "apps.noMatches" : "apps.noServices")}
              </p>
            )}
          </section>
          <aside className="space-y-3">
            <div className="deck-surface deck-side">
              <h2>{t("apps.coverage")}</h2>
              <p>
                <strong className="text-3xl font-semibold tabular-nums">{enrolled}</strong>
                <span className="ms-2 text-sm text-muted-foreground">
                  / {services.length} · {t("apps.enrolled")}
                </span>
              </p>
              <div className="flex h-1.5 gap-0.5 overflow-hidden rounded" aria-hidden>
                {summary.map((k) => <i key={k} style={{ flex: counts.get(k) }} className={bar[tones[k]]} />)}
              </div>
              <dl className="grid gap-2">
                {summary.map((k) => (
                    <div key={k} className="flex justify-between gap-4 text-sm">
                      <dt className="flex items-center gap-2 text-muted-foreground">
                        <i className={"size-2 rounded-full " + bar[tones[k]]} />
                        {t(label(k))}
                      </dt>
                      <dd className="tabular-nums">{counts.get(k)}</dd>
                    </div>
                  ))}
              </dl>
            </div>
            <div className="flex items-start gap-2 rounded-lg border bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />
              {t("apps.configNote")}
            </div>
          </aside>
        </div>
      </div>
      <section className="mt-5" aria-labelledby="platform-capabilities-title">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <div>
            <h2 className="text-section" id="platform-capabilities-title">{t("apps.platformCapabilities")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("apps.platformCapabilitiesHint")}</p>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <WeirAccess app={id} />
          <BeaconAccess app={id} />
          <ParleyAccess app={id} />
          <BerthAccess app={id} />
        </div>
      </section>
      {choice && (
        <Choose
          services={choice === "all" ? left : left.filter((s) => s.name === choice)}
          initial={choice === "all" ? [] : [choice]}
          onClose={closeChoice}
          onChoose={(names) => {
            closeChoice();
            setJob({ app, close: false, legacyTill: left.some((s) => s.legacyTill), services: names });
          }}
        />
      )}
      {job && <SetUp job={job} onClose={() => setJob(undefined)} />}
    </>
  );
}

type Credential = NonNullable<ReturnType<typeof useCredentials>[Kept["name"]]>;
type RowState = Credential["state"] | "off" | "broken" | "none" | "unread";
const tones = { ready: "ok", unused: "info", missing: "warn", invalid: "bad", unknown: "warn", checking: "off", off: "warn", broken: "bad", none: "off", unread: "off" } satisfies Record<RowState, Tone>;
const bar = { ok: "bg-success", info: "bg-brand-ink", warn: "bg-warning", bad: "bg-destructive", off: "bg-border" };
const serviceGroups = [
  { key: "communication", names: ["bell", "lark"] },
  { key: "commerce", names: ["till"] },
  { key: "content", names: ["crate", "murmur"] },
  { key: "product", names: ["mast"] },
] as const satisfies ReadonlyArray<{ key: string; names: readonly string[] }>;
function label(state: RowState) {
  if (state === "unread") return "apps.unreadState";
  if (state === "off" || state === "broken" || state === "none") return `apps.standing.${state}` as const;
  return `apps.credentials.${state}` as const;
}

function Row({ service: s, app, state, credential, canRepair, open }: {
  service: Kept; app: string; state: RowState; credential?: Credential; canRepair: boolean; open?: () => void;
}) {
  const { t } = useTranslation();
  const standing = s.apps?.[app];
  const { to, search } = keepers[s.name].settings(app);
  const name = t(`services.${s.name}.name`);
  const mode = s.manifest?.entry.mode ?? "native";
  const category = s.manifest?.category ?? (s.of === "app" ? "business" : "platform");
  const retry = s.retry ?? (state === "unknown" ? credential?.retry : undefined);
  const problem = s.error ?? credential?.error;
  return (
    <li className="deck-app-row">
      <div className="min-w-0">
        <ServiceName service={s} />
        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] leading-4 text-muted-foreground" aria-label={t("apps.serviceEntry")}>
          <span className="rounded border bg-muted/40 px-1.5 py-0.5">{t(`apps.entryMode.${mode}`)}</span>
          <span className="rounded border bg-muted/40 px-1.5 py-0.5">{t(`apps.category.${category}`)}</span>
        </div>
      </div>
      <span className="deck-purpose">{t(`services.${s.name}.about`)}</span>
      <div className="min-w-0">
        {state === "unread" && !s.error ? <Skeleton className="h-5 w-16" /> : <StatusPill tone={tones[state]}>{t(state === "unread" ? "apps.serviceUnread" : label(state))}</StatusPill>}
        {problem && <p className="mt-1 break-words text-xs text-destructive">{problem.message}</p>}
      </div>
      <div className="deck-row-action flex flex-col items-end gap-1">
        {retry && <Button type="button" variant="link" size="sm" className={moreLink} onClick={retry} aria-label={t("apps.retryService", { name })}>{t("apps.again")}</Button>}
        {state === "missing" && canRepair && <RepairCredential service={s} app={app} />}
        {standing ? (
          <Link to={to as "/"} search={search as never} aria-label={t("apps.settingsOf", { name })} className={moreLink}>
            {t("apps.manageService", { name })}
          </Link>
        ) : (
          open && (
            <Button type="button" variant="link" size="sm" className={moreLink} onClick={open} aria-label={t("apps.setUpOne", { name })}>
              {t("apps.setUpDo")}
            </Button>
          )
        )}
      </div>
    </li>
  );
}
