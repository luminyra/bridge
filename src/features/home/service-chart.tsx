import type { Attention } from "@luminyra/console/embed";
import { Link } from "@tanstack/react-router";
import { Check, Clock3, Ellipsis, KeyRound, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { showServiceCode } from "@/lib/text";
import type { Shown } from "@/context/services";
import { serviceGroups } from "@/lib/navigation";
import type { Name } from "@/places";
import { serviceState, states } from "./service-state";

const marks = {
  alert: { icon: TriangleAlert, color: "var(--destructive)" },
  waiting: { icon: Clock3, color: "var(--warning)" },
  clear: { icon: Check, color: "var(--success)" },
  apart: { icon: KeyRound, color: "var(--info)" },
  reading: { icon: Ellipsis, color: "var(--muted-foreground)" },
};

export function ServiceChart({ services, results }: { services: Shown[]; results: Partial<Record<Name, Attention>> }) {
  const { t, i18n } = useTranslation();
  const showCode = showServiceCode(i18n);
  const entries = services.map(({ name, standing }) => ({ name, state: serviceState(standing, results[name]) }));
  if (!entries.length) return null;
  const parts = states.map(state => ({ state, count: entries.filter(s => s.state === state).length })).filter(p => p.count);
  const attention = entries.filter(s => s.state === "alert" || s.state === "waiting").length;
  return <section className="deck-service-chart deck-surface" aria-labelledby="service-chart-title">
    <header className="min-w-0">
      <h2 id="service-chart-title" className="text-section">{t("home.chart.title")}</h2>
      <p className="my-2 flex flex-wrap items-baseline gap-1.5 text-xs text-muted-foreground"><strong className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">{attention}</strong><span>/ {entries.length}</span><span>{t("home.chart.needs")}</span></p>
      <div aria-hidden className="flex h-3 gap-px overflow-hidden rounded-md bg-muted">{parts.map(({ state, count }) => <span key={state} style={{ flex: count, backgroundColor: marks[state].color }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs" aria-label={t("home.chart.legend")}>
        {parts.map(({ state, count }) => {
          const { icon: Icon, color } = marks[state];
          return <li key={state} className="inline-flex items-center gap-1"><Icon aria-hidden className="size-3.5" style={{ color }} />{t(`home.chart.${state}`)} <b className="tabular-nums">{count}</b></li>;
        })}
      </ul>
    </header>
    <div className="grid min-w-0 gap-2">
      <p className="text-xs text-muted-foreground">{t("home.chart.hint")}</p>
      {serviceGroups(entries).map(({ group, services: row }) => <div key={group} className="deck-chart-row">
        <span className="text-xs font-medium">{t(`nav.groups.${group}`)}</span>
        <div className="flex min-w-0 flex-wrap gap-1">
          {row.map(({ name, state }) => {
            const { icon: Icon, color } = marks[state];
            const title = t(`services.${name}.name`);
            const label = [title, showCode && name, t(`home.chart.${state}`)].filter(Boolean).join(" · ");
            return <Link key={name} to={`/${name}` as "/"} title={label} aria-label={label} className="deck-chart-cell" style={{ color }}>
              <Icon className="size-3.5" aria-hidden /><span>{showCode ? name : title}</span>
            </Link>;
          })}
        </div>
      </div>)}
    </div>
  </section>;
}
