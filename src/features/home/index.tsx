import { type Attention, HomeBody, Report } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { Section } from "@luminyra/console/section";
import { BellRing, Clock3, ListChecks, Star } from "lucide-react";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Failure } from "@/components/failure";
import { ServiceName } from "@/components/service-name";
import { useApps } from "@/context/apps";
import { Embedding } from "@/context/embedding";
import { type Shown, useModule, useRenewals, useServices } from "@/context/services";
import { Shortcuts } from "@/hooks/use-shortcuts";
import type { Name } from "@/places";
import { Favorite } from "./directory";

type Filter = "all" | "app" | "platform" | "waiting" | "alert";
type Results = Partial<Record<Name, Attention>>;

function matches(service: Shown, status: Attention | undefined, filter: Filter) {
  if (filter === "all" || service.of === filter) return true;
  if (service.standing === "failed") return filter === "alert";
  return service.standing === "open" && (status === filter || (status === "both" && (filter === "waiting" || filter === "alert")));
}

export function HomePage() {
  const { t } = useTranslation();
  const { current, app } = useApps();
  const appName = current?.name || app;
  const services = useServices();
  const { favorites, recent } = useContext(Shortcuts);
  const [filter, select] = useState<Filter>("all");
  const [results, setResults] = useState<Results>({});
  const report = useCallback((name: Name, status: Attention) => {
    setResults((old) => old[name] === status ? old : { ...old, [name]: status });
  }, []);
  const count = (value: Filter) => services.filter((s) => matches(s, results[s.name], value)).length;
  const apart = services.filter((s) => s.standing === "apart").length;
  const reviewing = filter === "waiting" || filter === "alert";
  const checking = services.some((s) => s.standing === "asking" || (s.standing === "open" && (!results[s.name] || results[s.name] === "loading")));
  const shortcuts = (names: Name[], pinned: boolean) => {
    const links = names.flatMap((name) => services.filter((s) => s.name === name && s.standing !== "asking"));
    const Icon = pinned ? Star : Clock3;
    return !!links.length && (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="size-4" aria-hidden />{t(pinned ? "home.starred" : "home.recent")}</span>
        {links.map((s) => <Link key={s.name} to={`/${s.name}` as "/"} className="py-1 hover:underline">{t(`services.${s.name}.name`)} · {s.name}</Link>)}
      </div>
    );
  };
  return (
    <>
      <PageHeader title={t("nav.pages.home")} description={appName ? t("home.ofApp", { name: appName }) : t("home.ofAll")}
        actions={current && <Link className={moreLink} to="/apps/$app" params={{ app: current.appId }}>{t("home.manage")}</Link>} />
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 empty:hidden">
        {shortcuts(favorites, true)}
        {shortcuts(recent.filter((name) => !favorites.includes(name)), false)}
      </div>
      <div role="group" aria-label={t("home.scope")} className="mb-5 flex flex-wrap gap-1 border-b pb-3">
        {(["all", "app", "platform", "waiting", "alert"] as const).map((value) => (
          <button type="button" key={value} aria-pressed={filter === value} onClick={() => select(value)}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted aria-pressed:bg-brand-wash aria-pressed:text-brand-ink">
            {value === "waiting" && <ListChecks className="size-4" aria-hidden />}
            {value === "alert" && <BellRing className="size-4" aria-hidden />}
            {t(`home.${value}`)}<span className="text-xs tabular-nums">{count(value)}</span>
          </button>
        ))}
      </div>
      {reviewing && (
        <div role="status" className="mb-4 text-sm text-muted-foreground empty:hidden">
          {checking ? t("home.checking") : count(filter) === 0 && t("home.clear")}
          {!!apart && <p>{t("home.sources", { n: apart })}</p>}
        </div>
      )}
      {(["app", "platform"] as const).map((scope) => {
        const group = services.filter((s) => s.of === scope);
        return (
          <div key={scope} hidden={!group.some((s) => matches(s, results[s.name], filter))} className="mb-7">
            <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-sm font-semibold">{t(`home.${scope}`)}</h2>
              <span className="min-w-0 break-all text-xs text-muted-foreground">{scope === "app" ? appName || t("apps.every") : t("home.platformHint")}</span>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
              {group.map((s, index) => (
                <Summary key={s.name} service={s} report={report} visible={matches(s, results[s.name], filter)}
                  priority={reviewing || favorites.includes(s.name)}
                  delay={1500 + (index + (scope === "app" ? 0 : count("app"))) * 150} />
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}

// Visible cards load first. Stagger the other summaries so the workspace can
// report pending work even if the operator never scrolls to the last card.
function Summary({ service, priority, delay, visible, report }: {
  service: Shown; priority: boolean; delay: number; visible: boolean; report: (name: Name, status: Attention) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(priority);
  const update = useCallback((status: Attention) => report(service.name, status), [service.name, report]);
  useEffect(() => {
    if (ready) return;
    if (priority) { setReady(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setReady(true);
    }, { rootMargin: "100px" });
    observer.observe(ref.current!);
    const timer = setTimeout(() => setReady(true), delay);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [ready, priority, delay]);
  return (
    <div hidden={!visible} ref={ref} className="min-w-0">
      <Report value={update}>
        <Card service={service} ready={ready} />
      </Report>
    </div>
  );
}

function Card({ service, ready }: { service: Shown; ready: boolean }) {
  const { t } = useTranslation();
  const label = t(`services.${service.name}.name`);
  const report = useContext(Report);
  return (
    <Section
      flush
      title={<ServiceName service={service} />}
      action={<><Favorite name={service.name} /><Link to={`/${service.name}` as "/"} aria-label={t("home.open", { name: label })} className={moreLink}>{t("embed.open")}</Link></>}
      className="h-full [&>:first-child]:flex-row [&>:first-child]:items-center [&>:first-child]:justify-between [&>:last-child]:gap-0"
    >
      <Failure className="m-4 w-auto sm:m-5" onFailure={() => report?.("alert")}>
        {service.standing === "apart" ? <p className="px-4 py-4 text-sm text-pretty text-muted-foreground sm:px-5">{t("home.apart")}</p> : service.standing === "failed" ? <ErrorAlert error={service.error} className="m-4 w-auto sm:m-5" /> : service.standing === "asking" || !ready ? <Waiting /> : <Body service={service} />}
      </Failure>
    </Section>
  );
}

function Body({ service }: { service: Shown }) {
  const module = useModule(service);
  const renewals = useRenewals(service.name);
  const report = useContext(Report);
  useEffect(() => {
    if (module.error) report?.("alert");
  }, [module.error, report]);
  if (module.error) return <ErrorAlert error={module.error} className="m-4 w-auto sm:m-5" />;
  if (!module.data) return <Waiting />;
  const { Home } = module.data;
  return (
    <Embedding name={service.name}>
      <Home key={renewals} />
    </Embedding>
  );
}

const Waiting = () => <HomeBody loading figures={[]} count={0} done="" />;
