import { Logo } from "@luminyra/console/logo";
import { NavGroups } from "@luminyra/console/sidebar";
import { Sidebar as SidebarRoot, SidebarRail, useSidebar } from "@luminyra/console/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@luminyra/console/ui/tooltip";
import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import { LayoutDashboard, LayoutGrid, type LucideIcon, UserSearch } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { AppSwitcher } from "@/components/layout/app-switcher";
import { type Shown, useServices, useWard } from "@/context/services";
import { isKeeper } from "@/lib/keepers";
import { serviceOf } from "@/router";

// AppSidebar is the way around: at the left a rail with an entry for each
// service, those about the picked app over those about the platform, and
// beside it the pages of the service that is open, which its console lists in
// panel, or deck's own.
export function AppSidebar({ panel }: { panel: (at: HTMLElement | null) => void }) {
  const { t } = useTranslation();
  const pathname = useLocation({ select: (l) => l.pathname });
  const services = useServices();
  const ward = useWard();
  const open = serviceOf(pathname);
  const service = services.find((s) => s.name === open);
  const own = [
    { to: "/", label: t("nav.pages.home"), icon: LayoutDashboard, active: pathname === "/" },
    ...(ward || services.some((s) => isKeeper(s.name)) ? [{ to: "/apps", label: t("nav.pages.apps"), icon: LayoutGrid, active: pathname === "/apps" || pathname.startsWith("/apps/") }] : []),
    ...(ward ? [{ to: "/people", label: t("nav.pages.people"), icon: UserSearch, active: pathname.startsWith("/people") }] : []),
  ];
  const of = (kind: Shown["of"]) => services.filter((s) => s.of === kind);
  return (
    <SidebarRoot collapsible="icon" role="navigation">
      <div className="flex min-h-0 flex-1">
        <div className="no-scrollbar flex w-18 shrink-0 flex-col items-center overflow-y-auto border-r group-data-[collapsible=icon]:border-r-0">
          <Link to="/" aria-label="deck" className="grid h-14 w-full shrink-0 place-items-center border-b outline-sidebar-ring -outline-offset-2 focus-visible:outline-2">
            <Logo className="size-8" />
          </Link>
          <ul className="flex w-full flex-col items-center gap-1 py-2.5">
            <Entry to="/" icon={LayoutDashboard} label={t("nav.home")} hint={t("nav.homeHint")} on={!open} />
            {of("app").map((s) => <ServiceEntry key={s.name} service={s} on={s.name === open} />)}
          </ul>
          {of("platform").length > 0 && (
            <ul className="flex w-full flex-col items-center gap-1 border-t py-2.5">
              {of("platform").map((s) => <ServiceEntry key={s.name} service={s} on={s.name === open} />)}
            </ul>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
          <div className="flex h-14 shrink-0 flex-col justify-center border-b px-5">
            <span className="truncate text-base leading-tight font-semibold">{service ? t(`services.${service.name}.name`) : "deck"}</span>
            <span className="truncate text-xs text-sidebar-muted">{service ? service.name : t("nav.tagline")}</span>
          </div>
          <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-4">
            {service?.of !== "platform" && (
              <div className="px-3 pt-3">
                <AppSwitcher />
              </div>
            )}
            {open ? <div ref={panel} className="flex flex-col gap-2 first:pt-2" /> : <NavGroups groups={[{ items: own }]} />}
          </div>
        </div>
      </div>
      <SidebarRail className="w-2 group-data-[side=left]:right-0 after:start-auto after:end-0 ltr:translate-x-0" />
    </SidebarRoot>
  );
}

function ServiceEntry({ service: { name, icon, standing, error }, on }: { service: Shown; on: boolean }) {
  const { t } = useTranslation();
  const failed = standing === "failed" && t("services.failing", { reason: error?.message ?? "" });
  return (
    <Entry
      to={`/${name}`}
      icon={icon}
      label={t(`services.${name}.name`)}
      on={on}
      mark={failed || undefined}
      hint={
        <span className="flex flex-col">
          <span className="font-medium">{name}</span>
          <span>{t(`services.${name}.about`)}</span>
          {failed && <span>{failed}</span>}
        </span>
      }
    />
  );
}

// Entry is a place on the rail: an icon over a short word. mark says that
// something is wrong with it.
function Entry({ to, icon: Icon, label, hint, on, mark }: { to: string; icon: LucideIcon; label: string; hint: ReactNode; on: boolean; mark?: string }) {
  const { setOpenMobile } = useSidebar();
  return (
    <li className="relative">
      {on && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-xl bg-sidebar-accent" aria-hidden="true" />}
      <Tooltip>
        <TooltipTrigger
          render={
            <Link
              to={to as "/"}
              aria-current={on ? "true" : undefined}
              aria-label={mark ? `${label}, ${mark}` : label}
              onClick={() => setOpenMobile(false)}
              className={cn("relative z-1 flex size-14 flex-col items-center justify-center gap-1 rounded-xl text-sidebar-muted outline-sidebar-ring transition-colors hover:text-sidebar-foreground focus-visible:outline-2", on ? "text-sidebar-accent-foreground hover:text-sidebar-accent-foreground" : "hover:bg-sidebar-foreground/5")}
            />
          }
        >
          <span className="relative">
            <Icon className="size-5" aria-hidden="true" />
            {mark && <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full border-2 border-sidebar bg-destructive" aria-hidden="true" />}
          </span>
          <span className={cn("max-w-full truncate px-0.5 text-[0.6875rem] leading-none", on && "font-medium")}>{label}</span>
        </TooltipTrigger>
        <TooltipContent side="right">{hint}</TooltipContent>
      </Tooltip>
    </li>
  );
}
