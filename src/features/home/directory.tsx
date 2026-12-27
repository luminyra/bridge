import { PageHeader } from "@luminyra/console/page-header";
import { Input } from "@luminyra/console/ui/input";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Star } from "lucide-react";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";

import { ServiceName } from "@/components/service-name";
import { useServices } from "@/context/services";
import { Shortcuts } from "@/hooks/use-shortcuts";
import { serviceGroups } from "@/lib/navigation";
import type { Name } from "@/places";

export function Favorite({ name }: { name: Name }) {
  const { t } = useTranslation();
  const { favorites, toggle } = useContext(Shortcuts);
  const saved = favorites.includes(name);
  const label = t(saved ? "home.unpin" : "home.pin", { name: t(`services.${name}.name`) });
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={saved} onClick={() => toggle(name)}
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:text-brand-ink">
      <Star className="size-4" fill={saved ? "currentColor" : "none"} aria-hidden />
    </button>
  );
}

export function Directory() {
  const { t } = useTranslation();
  const [query, search] = useState("");
  const needle = query.trim().toLowerCase();
  const groups = serviceGroups(useServices()).map(({ group, services }) => ({
    group,
    services: services.filter(({ name }) => [name, t(`services.${name}.name`), t(`services.${name}.about`), t(`nav.groups.${group}`), name === "ward" ? "iam" : ""]
      .some((field) => field.toLowerCase().includes(needle))),
  })).filter(({ services }) => services.length);
  return (
    <>
      <PageHeader title={t("nav.directory")} actions={<Input type="search" aria-label={t("nav.search")} placeholder={t("nav.search")} value={query} onChange={(e) => search(e.target.value)} />} />
      {!groups.length && <p role="status">{t("nav.noMatch")}</p>}
      {groups.map(({ group, services }) => (
        <details key={group + !!needle} open className="group border-t py-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
            <ChevronDown className="size-4 -rotate-90 group-open:rotate-0" aria-hidden />{t(`nav.groups.${group}`)}
          </summary>
          <div className="mt-3 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {services.map((s) => (
              <div key={s.name} className="flex items-start rounded-xl border bg-card p-3 hover:border-brand-ink">
                <Link to={`/${s.name}` as "/"} className="min-w-0 flex-1 text-sm">
                  <ServiceName service={s} />
                  <span className="mt-2 block text-muted-foreground">{t(`services.${s.name}.about`)}</span>
                  {s.standing === "failed" && <span className="text-destructive">{s.error?.message}</span>}
                  {s.standing === "apart" && <span className="text-brand-ink">{t("services.signIn")}</span>}
                </Link>
                <Favorite name={s.name} />
              </div>
            ))}
          </div>
        </details>
      ))}
    </>
  );
}
