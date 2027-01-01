import { AppLookup } from "@luminyra/console/app-lookup";
import { useHost } from "@luminyra/console/embed";
import { Sidebar, switcherTrigger } from "@luminyra/console/sidebar";
import { useSidebar } from "@luminyra/console/ui/sidebar";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { listOf, nav, within } from "@/components/layout/nav";
import { useSession } from "@/context/session";
import { useAuditSearch } from "@/hooks/use-app-of-page";
import { useApps } from "@/hooks/use-apps";
import { useCurrentApp } from "@/hooks/use-current-app";
import type { App } from "@/lib/api";
import { int } from "@/lib/format";
import { overviewQuery } from "@/lib/queries";

const AddApp = lazy(() => import("@/features/app-settings/add-app").then((m) => ({ default: m.AddApp })));

// AppSwitcher picks the app whose pages follow it, or adds one. It stays on the
// same list of the other app, also when an item of it is open.
function AppSwitcher({ current, onAdd }: { current: App; onAdd: () => void }) {
  const { t } = useTranslation();
  const { me } = useSession();
  const { setOpenMobile } = useSidebar();
  const apps = useApps();
  const navigate = useNavigate();
  const list = useLocation({ select: (l) => listOf(l.pathname) });
  return (
    <AppLookup items={apps} value={current.appId} triggerClassName={switcherTrigger} aria-label={t("nav.switchApp", { name: current.name })} onChange={id => { setOpenMobile(false); void navigate({ to: (`/apps/${encodeURIComponent(id)}${list}`) as "/" }); }} actions={me.settings ? [{ label: t("addApp.title"), run: onAdd }] : []} />
  );
}

export function AppSidebar() {
  const { t } = useTranslation();
  const { me } = useSession();
  const app = useCurrentApp();
  const hosted = !!useHost();
  const search = useAuditSearch();
  const [adding, setAdding] = useState(false);
  const pathname = useLocation({ select: (l) => l.pathname });
  const { data } = useQuery({ ...overviewQuery(app?.appId ?? ""), enabled: me.apps.some((a) => a.appId === app?.appId) });
  const waiting = int(data?.openCaseCount);
  const appeals = int(data?.openAppealCount);
  const groups = nav(app?.appId).map((group) => ({
    title: t(`nav.groups.${group.title}`),
    head: group.title === "app" && app && !hosted && <AppSwitcher current={app} onAdd={() => setAdding(true)} />,
    items: group.items.map((item) => ({
      to: item.path,
      search: item.label === "audit" ? search : undefined,
      label: t(`nav.pages.${item.label}`),
      icon: item.icon,
      active: within(pathname, item),
      ...(item.label === "reports" && waiting > 0 && { count: waiting, countLabel: t("cases.waiting", { count: waiting }) }),
      ...(item.label === "appeals" && appeals > 0 && { count: appeals, countLabel: t("appeals.waiting", { count: appeals }) }),
    })),
  }));
  return (
    <>
      <Sidebar tagline={t("nav.tagline")} groups={groups} />
      {adding && <Suspense><AddApp onClose={() => setAdding(false)} /></Suspense>}
    </>
  );
}
