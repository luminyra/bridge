import { useSidebar } from "@luminyra/console/ui/sidebar";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Blocks, CircleAlert, Copy } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { showServiceCode } from "@/lib/text";
import type { Shown } from "@/context/services";
import type { serviceGroups } from "@/lib/navigation";
import type { workspacePages } from "@/lib/workspace-pages";
import type { Name } from "@/places";

export function ServiceRail({ groups, open, pathname, pages }: {
  groups: ReturnType<typeof serviceGroups<Shown>>; open?: Name; pathname: string; pages: ReturnType<typeof workspacePages>;
}) {
  const { t, i18n } = useTranslation();
  const showCode = showServiceCode(i18n);
  const { openMobile, setOpenMobile } = useSidebar();
  const rail = useRef<HTMLDivElement>(null);
  const close = () => setOpenMobile(false);
  useEffect(() => {
    if (!openMobile) return;
    const frame = requestAnimationFrame(() => rail.current?.querySelector<HTMLElement>('[data-current="true"]')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [openMobile]);
  return (
    <div ref={rail} className="deck-rail flex min-h-0 flex-1 flex-col">
      <Link to="/" aria-label={t("nav.home")} onClick={close} className="flex h-14 shrink-0 items-center gap-2.5 px-5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Copy className="size-6 text-brand-ink" strokeWidth={1.75} aria-hidden />
        <b className="text-xl tracking-tight group-data-[collapsible=icon]:hidden">deck</b>
      </Link>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-4 group-data-[collapsible=icon]:px-1">
        <section aria-label={t("nav.home")} className="border-b pb-3 pt-2">
          <h2 className="deck-rail-heading">{t("nav.home")}</h2>
          <div className="mt-1 flex group-data-[collapsible=icon]:flex-col">
            {pages.filter((p) => p.to !== "/services").map(({ to, label, icon: Icon }) => {
              const active = pathname === to || (to !== "/" && pathname.startsWith(to + "/"));
              return <Link key={to} to={to} title={t(label)} aria-label={t(label)} aria-current={active ? "page" : undefined} data-current={active} onClick={close} className="deck-shortcut">
                <Icon className="size-4" aria-hidden /><span className="group-data-[collapsible=icon]:sr-only">{t(label)}</span>
              </Link>;
            })}
          </div>
        </section>
        <div className="flex items-center justify-between px-2 pb-1 pt-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="text-sm font-semibold group-data-[collapsible=icon]:sr-only">{t("nav.services")}</span>
          <Link to="/services" onClick={close} title={t("nav.directory")} aria-label={t("nav.directory")} aria-current={pathname === "/services" ? "page" : undefined} data-current={pathname === "/services"} className="deck-directory-nav">
            <Blocks className="hidden size-4 group-data-[collapsible=icon]:block" aria-hidden /><span className="group-data-[collapsible=icon]:sr-only">{t("nav.catalogLink")}</span><ArrowUpRight className="size-3.5 group-data-[collapsible=icon]:hidden" aria-hidden />
          </Link>
        </div>
        {groups.map(({ group, services }) => {
          const failed = services.filter((s) => s.standing === "failed").length;
          return <section key={group} aria-labelledby={"deck-nav-" + group} className="mt-3 group-data-[collapsible=icon]:mt-1.5">
            <h2 id={"deck-nav-" + group} className="deck-rail-heading">{t(`nav.groups.${group}`)}{failed > 0 && <span className="ms-2 text-destructive">{t("nav.failures", { n: failed })}</span>}</h2>
            <ul>{services.map((s) => {
              const active = s.name === open;
              const label = t(`services.${s.name}.name`);
              return <li key={s.name}><Link to={`/${s.name}` as "/"} onClick={close} title={showCode ? label + " · " + s.name : label} aria-current={active ? "location" : undefined} data-current={active} className="deck-service-entry">
                <s.icon className="size-4 shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:sr-only">{label}</span>
                {showCode && <span className={active ? "font-mono text-[11px] font-normal group-data-[collapsible=icon]:sr-only" : "sr-only"}>{s.name}</span>}
                {s.standing === "failed" && <span className="text-destructive"><CircleAlert className="size-3.5" aria-hidden /><span className="sr-only">{t("services.failing", { reason: s.error?.message ?? "" })}</span></span>}
              </Link></li>;
            })}</ul>
          </section>;
        })}
      </div>
    </div>
  );
}
