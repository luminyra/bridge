import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Favorite } from "@/components/favorite";
import { ServiceName } from "@/components/service-name";
import { type Shown, useServices } from "@/context/services";
import { matchingServices, serviceGroups } from "@/lib/navigation";

export function ServiceDirectory({ query, action }: { query: string; action?: (s: Shown) => ReactNode }) {
  const { t } = useTranslation();
  const matches = matchingServices(useServices(), query);
  const groups = serviceGroups(matches);
  return (
    <>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {groups.length ? t("directory.found", { count: matches.length }) : t("nav.noMatch")}
      </p>
      {groups.map(({ group, services }) => (
        <section key={group} className="mb-6">
          <h2 className="mb-2 font-semibold">{t(`nav.groups.${group}`)}</h2>
          <ul className="grid overflow-hidden rounded-xl border bg-card md:grid-cols-2 xl:grid-cols-3">
            {services.map((s) => (
              <li key={s.name} className="flex min-w-0 items-center gap-2 border-b p-3 focus-within:bg-muted/40 hover:bg-muted/40">
                <div className="min-w-0 flex-1">
                  <Link to={`/${s.name}` as "/"} className="block min-w-0 rounded-md text-sm outline-ring focus-visible:outline-2">
                    <ServiceName service={s} />
                    <span className="mt-1 block text-xs text-muted-foreground">{t(`services.${s.name}.about`)}</span>
                    {s.standing === "failed" && <span className="text-xs text-destructive">{s.error?.message}</span>}
                    {s.standing === "apart" && <span className="text-xs text-brand-ink">{t("services.signIn")}</span>}
                  </Link>
                  {action?.(s)}
                </div>
                <Favorite name={s.name} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
