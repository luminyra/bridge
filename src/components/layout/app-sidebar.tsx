import { Logo } from "@luminyra/console/logo";
import { NavGroups } from "@luminyra/console/sidebar";
import { Sidebar as SidebarRoot, SidebarRail, useSidebar } from "@luminyra/console/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@luminyra/console/ui/tooltip";
import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import { Blocks, ChevronDown, LayoutDashboard, LayoutGrid, type LucideIcon, ServerCog, UserSearch } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { AppSwitcher } from "@/components/layout/app-switcher";
import { type Shown, useServices, useWard } from "@/context/services";
import { isKeeper } from "@/lib/keepers";
import { serviceGroups } from "@/lib/navigation";
import { serviceOf } from "@/router";

// The rail groups the services that are open to the operator. Beside it are
// the pages of the active console, which it lists in panel, or deck's own.
export function AppSidebar({ panel }: { panel: (at: HTMLElement | null) => void }) {
  const { t } = useTranslation();
  const pathname = useLocation({ select: (l) => l.pathname });
  const services = useServices();
  const ward = useWard();
  const open = serviceOf(pathname);
  const service = services.find((s) => s.name === open);
  const groups = serviceGroups(services);
  const operations = groups.find((g) => g.group === "operations")?.services ?? [];
  const unavailable = operations.filter((s) => s.standing === "failed").length;
  const [folded, fold] = useState<string[]>([]);
  const activeOperation = operations.find((s) => s.name === open);
  const tools = operations.map((s) => ({
    to: "/" + s.name, label: `${t(`services.${s.name}.name`)} · ${s.name}`, icon: s.icon, active: s.name === open,
  }));
  const own = [
    { to: "/", label: t("nav.pages.home"), icon: LayoutDashboard, active: pathname === "/" },
    { to: "/services", label: t("nav.directory"), icon: Blocks, active: pathname === "/services" },
    ...(ward || services.some((s) => isKeeper(s.name)) ? [{ to: "/apps", label: t("nav.pages.apps"), icon: LayoutGrid, active: pathname === "/apps" || pathname.startsWith("/apps/") }] : []),
    ...(ward ? [{ to: "/people", label: t("nav.pages.people"), icon: UserSearch, active: pathname.startsWith("/people") }] : []),
  ];
  return (
    <SidebarRoot collapsible="icon" role="navigation">
      <div className="flex min-h-0 flex-1">
        <div className="deck-rail flex w-18 shrink-0 flex-col items-center overflow-y-auto overscroll-contain border-r group-data-[collapsible=icon]:border-r-0">
          <Link to="/" aria-label="deck" className="grid h-14 w-full shrink-0 place-items-center border-b outline-sidebar-ring -outline-offset-2 focus-visible:outline-2">
            <Logo className="size-8" />
          </Link>
          <ul className="flex w-full justify-center py-1.5">
            <Entry to="/" icon={LayoutDashboard} label={t("nav.home")} hint={t("nav.homeHint")} on={!open} />
          </ul>
          {groups.map(({ group, services }) => group === "operations" ? (
            <ul key={group} className="sticky bottom-0 z-10 mt-auto flex w-full justify-center border-t bg-sidebar py-1">
              <Entry to={`/${(activeOperation ?? services[0]).name}`} icon={ServerCog} label={t("nav.groups.operations")}
                mark={unavailable ? t("nav.failures", { n: unavailable }) : undefined} hint={services.map((s) => s.name).join(" · ")} on={!!activeOperation} />
            </ul>
          ) : (
            <div key={group} className="w-full border-t py-1.5 [@media(max-height:800px)]:py-1">
              <button type="button" aria-expanded={!folded.includes(group) || services.some((s) => s.name === open)}
                aria-label={t("nav.toggle", { name: t(`nav.groups.${group}`) })}
                disabled={services.some((s) => s.name === open)}
                onClick={() => fold((list) => list.includes(group) ? list.filter((g) => g !== group) : [...list, group])}
                className="group/fold flex min-h-6 w-full items-center justify-center gap-0.5 rounded-md text-center text-[0.6875rem] leading-3.5 font-medium text-balance text-sidebar-muted enabled:hover:text-sidebar-foreground">
                {t(`nav.groups.${group}`)}
                <ChevronDown className="size-3 shrink-0 group-disabled/fold:hidden group-aria-[expanded=false]/fold:-rotate-90" aria-hidden />
              </button>
              <ul aria-label={t(`nav.groups.${group}`)} hidden={folded.includes(group) && !services.some((s) => s.name === open)} className="flex flex-col items-center gap-0.5 [&[hidden]]:hidden [@media(max-height:800px)]:gap-0">
                {services.map((s) => <ServiceEntry key={s.name} service={s} on={s.name === open} />)}
              </ul>
            </div>
          ))}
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
            {!open && <NavGroups groups={[{ items: own }]} />}
            {open && !activeOperation && <div ref={panel} className="flex flex-col gap-2 first:pt-2" />}
            {(!open || activeOperation) && tools.length > 0 && <NavGroups groups={[{ title: t("nav.groups.operations"), items: tools }]} />}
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
  const { openMobile, setOpenMobile } = useSidebar();
  const entry = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    if (!on) return;
    entry.current?.scrollIntoView({ block: "nearest" });
    if (!openMobile) return;
    // Let the sheet remember its trigger before focusing the current service.
    const frame = requestAnimationFrame(() => entry.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [on, openMobile]);
  return (
    <li className="relative">
      {on && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-xl bg-sidebar-accent" aria-hidden="true" />}
      <Tooltip>
        <TooltipTrigger
          render={
            <Link
              ref={entry}
              to={to as "/"}
              aria-current={on ? "true" : undefined}
              aria-label={mark ? `${label}, ${mark}` : label}
              onClick={() => setOpenMobile(false)}
              className={cn("relative z-1 flex min-h-12 w-16 scroll-my-1 flex-col items-center justify-center gap-1 rounded-xl py-1 text-sidebar-muted outline-sidebar-ring transition-colors hover:text-sidebar-foreground focus-visible:outline-2", on ? "text-sidebar-accent-foreground hover:text-sidebar-accent-foreground" : "hover:bg-sidebar-foreground/5")}
            />
          }
        >
          <span className="relative">
            <Icon className="size-5" aria-hidden="true" />
            {mark && <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full border-2 border-sidebar bg-destructive" aria-hidden="true" />}
          </span>
          <span className={cn("text-center text-[0.6875rem] leading-3 text-balance", on && "font-medium")}>{label}</span>
        </TooltipTrigger>
        <TooltipContent side="right">{hint}</TooltipContent>
      </Tooltip>
    </li>
  );
}
