import { optionIcon } from "@luminyra/console/option-icons";
import { Crumbs } from "@luminyra/console/crumbs";
import type { Attention } from "@luminyra/console/embed";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Toggle } from "@luminyra/console/ui/toggle";
import { Link } from "@tanstack/react-router";
import { Activity, AppWindow, ArrowRight, BellRing, Clock3, Layers, Server, Star } from "lucide-react";
import { useCallback, useContext, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { showServiceCode } from "@/lib/text";
import { useApps } from "@/context/apps";
import { type Shown, useServices } from "@/context/services";
import { Shortcuts } from "@/hooks/use-shortcuts";
import { serviceGroups } from "@/lib/navigation";
import type { Name } from "@/places";
import type { QueueFilter } from "./queue";
import { Summary } from "./summary";
import { ServiceChart } from "./service-chart";

type View = "attention" | "alert" | "waiting" | "all";
type Scope = "all" | Shown["of"];
type Results = Partial<Record<Name, Attention>>;

function matches(service: Shown, status: Attention | undefined, view: View) {
  if (view === "all") return true;
  if (service.standing === "failed") return view !== "waiting";
  if (service.standing !== "open") return false;
  return status === "both" || (view === "attention" ? status === "waiting" || status === "alert" : status === view);
}

function QuickLinks({ names, services, pinned }: { names: Name[]; services: Shown[]; pinned?: boolean }) {
  const { t, i18n } = useTranslation();
  const showCode = showServiceCode(i18n);
  const links = names.filter((name) => services.some((s) => s.name === name && s.standing !== "asking"));
  if (!links.length) return null;
  const Icon = pinned ? Star : Clock3;
  return (
    <div className="grid gap-1 text-sm">
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {t(pinned ? "home.starred" : "home.recent")}
      </span>
      {links.map((name) => (
        <Link key={name} to={`/${name}` as "/"} className="rounded-md px-2 py-1.5 hover:bg-muted hover:text-brand-ink">
          {t(`services.${name}.name`)}{showCode && " · " + name}
        </Link>
      ))}
    </div>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  const { current, app, list } = useApps();
  const appName = current?.name || app;
  const names = useMemo(() => new Map(list.map((a) => [a.appId, a.name])), [list]);
  const services = useServices();
  const { favorites, recent } = useContext(Shortcuts);
  const [scope, selectScope] = useState<Scope>("all");
  const [view, selectView] = useState<View>("attention");
  const [filter, setFilter] = useState<QueueFilter>("allItems");
  const [alert, setAlert] = useState<HTMLUListElement | null>(null);
  const [pending, setPending] = useState<HTMLUListElement | null>(null);
  const [results, setResults] = useState<Results>({});
  const report = useCallback((name: Name, status: Attention) => {
    setResults((old) => (old[name] === status ? old : { ...old, [name]: status }));
  }, []);
  const inScope = (s: Shown) => scope === "all" || s.of === scope;
  const scoped = services.filter(inScope);
  const count = (v: View) => scoped.filter((s) => matches(s, results[s.name], v)).length;
  const visible = (s: Shown) => inScope(s) && matches(s, results[s.name], view);
  const apart = scoped.filter((s) => s.standing === "apart");
  const checking = scoped.some((s) => s.standing === "asking" || (s.standing === "open" && (!results[s.name] || results[s.name] === "loading")));
  const reviewing = view !== "all";
  const stateNote = !scoped.length ? t("home.noServices") : !checking && scoped.length > apart.length && count(view) === 0 ? t("home.clear") : null;
  const shortcuts = favorites.some((id) => scoped.some((s) => s.name === id)) || recent.some((id) => scoped.some((s) => s.name === id));
  return (
    <div className="deck-workspace">
      <Crumbs items={[{ label: t("nav.home") }, { label: t("nav.pages.home") }]} />
      <PageHeader
        title={t("home.workspaceTitle")}
        description={appName ? t("home.ofApp", { name: appName }) : t("home.ofAll")}
        actions={
          <>
            <label htmlFor="workspace-scope" className="text-sm text-muted-foreground">
              {t("home.scope")}
            </label>
            <SelectDropdown
              id="workspace-scope"
              size="sm"
              className="w-auto"
              value={scope}
              onChange={(value) => selectScope(value as Scope)}
              items={(["all", "app", "platform"] as const).map((value) => ({ value, icon: optionIcon({ all: Layers, app: AppWindow, platform: Server }[value]), label: t(value === "all" ? "home.anyScope" : `home.${value}`) }))}
            />
            {current && (
              <Link className={moreLink} to="/apps/$app" params={{ app: current.appId }}>
                {t("home.manage")}
              </Link>
            )}
          </>
        }
      />
      <div className="deck-metrics" role="group" aria-label={t("home.activity")}>
        {(
          [
            ["attention", Activity],
            ["alert", BellRing],
            ["waiting", Clock3],
            ["all", Layers],
          ] as const
        ).map(([value, Icon]) => (
          <Toggle
            size="sm"
            className="h-auto min-w-0 rounded-none p-4"
            key={value}
            pressed={view === value}
            onPressedChange={(pressed) => {
              if (!pressed) return;
              selectView(value);
              setFilter("allItems");
            }}
          >
            <small>{t(`home.${value}`)}</small>
            <Icon aria-hidden="true" />
            <span>{count(value)}</span>
            <small>{t("home.countUnit")}</small>
          </Toggle>
        ))}
      </div>
      <ServiceChart services={scoped} results={results} />
      <div className="deck-columns">
        <div className="min-w-0 space-y-4">
          {reviewing && checking && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("home.checking")}
            </p>
          )}
          {reviewing && (
            <section className="deck-surface deck-inbox" aria-labelledby="queue-title">
              <h2 id="queue-title">{t("home.queue")}</h2>
              <div className="deck-tabs" role="group" aria-label={t("home.queue")}>
                {(["allItems", "alertItem", "pendingItem"] as const).map((v) => (
                  <Toggle size="sm" className="h-auto min-w-0 rounded-none px-0.5" key={v} pressed={filter === v} onPressedChange={(pressed) => { if (pressed) setFilter(v); }}>
                    {t(`home.${v}`)}
                  </Toggle>
                ))}
              </div>
              <div className="deck-queue-row deck-column-labels" aria-hidden="true">
                {(["issue", "source", "scopeColumn", "action"] as const).map((v) => (
                  <div key={v}>{t(`home.${v}`)}</div>
                ))}
              </div>
              <ul aria-label={t("home.alertItem")} hidden={filter === "pendingItem"} ref={setAlert} />
              <ul aria-label={t("home.pendingItem")} hidden={filter === "alertItem"} ref={setPending} />
              <div role="status" className="deck-empty-queue">
                {!checking && (stateNote ?? t("home.noItems"))}
              </div>
            </section>
          )}
          {scope === "platform" && <p className="text-xs text-muted-foreground">{t("home.platformHint")}</p>}
          {!reviewing && !scoped.length && <p role="status">{stateNote}</p>}
          {reviewing && count(view) > 0 && <h2 className="text-sm font-semibold text-muted-foreground">{t("home.notes")}</h2>}
          <div className="space-y-4">
            {serviceGroups(services).map(({ group, services: members }) => (
              <div key={group} hidden={!members.some(visible)}>
                {!reviewing && <h2 className="mb-2 font-semibold">{t(`nav.groups.${group}`)}</h2>}
                <div className="grid gap-3 2xl:grid-cols-2">
                  {members.map((s) => (
                    <Summary
                      key={s.name}
                      service={s}
                      report={report}
                      visible={visible(s)}
                      queue={reviewing ? { alert, pending } : undefined}
                      appNames={names}
                      scope={s.of === "platform" ? t("home.platform") : appName || t("home.unknownApp")}
                      priority={favorites.includes(s.name)}
                      delay={150 + services.indexOf(s) * 100}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="space-y-4">
          <div className="deck-surface deck-side">
            <h2>{t("home.shortcuts")}</h2>
            <QuickLinks names={favorites} services={scoped} pinned />
            <QuickLinks names={recent.filter((name) => !favorites.includes(name))} services={scoped} />
            {!shortcuts && <p className="text-sm text-muted-foreground">{t("home.shortcutsHint")}</p>}
            <Link to="/services" className="deck-directory-link">
              {t("nav.directory")}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          {reviewing && apart.length > 0 && (
            <div className="deck-surface deck-side">
              <h3 className="text-sm font-semibold">{t("home.sources", { n: apart.length })}</h3>
              {apart.map(({ name }) => (
                <Link key={name} className={moreLink} to={`/${name}` as "/"}>
                  {t(`services.${name}.name`)}
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
