import { AppLookup } from "@luminyra/console/app-lookup";
import { useHost } from "@luminyra/console/embed";
import { Sidebar, switcherTrigger } from "@luminyra/console/sidebar";
import { useSidebar } from "@luminyra/console/ui/sidebar";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { nav, type Page, within } from "@/components/layout/nav";
import { useSession } from "@/context/session";
import { useApps } from "@/hooks/use-apps";
import { useHostSearch } from "@/hooks/use-app-of-page";
import { useCurrentApp } from "@/hooks/use-current-app";
import type { App } from "@/lib/api";
import { unreadQuery } from "@/lib/queries";

const AddApp = lazy(() => import("@/features/app-settings/add-app").then((m) => ({ default: m.AddApp })));

// AppSwitcher picks the app whose pages follow it. It stays on the same
// page of the other app, or on its list when an item of it is open.
function AppSwitcher({ current }: { current: App }) {
  const { t } = useTranslation();
  const { me } = useSession();
  const { setOpenMobile } = useSidebar();
  const [adding, setAdding] = useState(false);
  const apps = useApps().data ?? [];
  const navigate = useNavigate();
  const pathname = useLocation({ select: (l) => l.pathname });
  const page = /^\/apps\/[^/]+\/([^/]+)/.exec(pathname)?.[1] ?? "notifications";
  const open = (path: string) => {
    setOpenMobile(false);
    void navigate({ to: path as "/" });
  };
  return (
    <>
      <AppLookup items={apps} value={current.appId} triggerClassName={switcherTrigger} aria-label={t("nav.switchApp", { name: current.name })} onChange={id => open(`/apps/${encodeURIComponent(id)}/${page}`)} actions={me.admin ? [{ label: t("appSettings.add"), run: () => setAdding(true) }] : []} />
      {adding && (
        <Suspense>
          <AddApp onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </>
  );
}

export function AppSidebar() {
  const { t } = useTranslation();
  const hosted = !!useHost();
  const search = useHostSearch();
  const app = useCurrentApp();
  const pathname = useLocation({ select: (l) => l.pathname });
  const unread = useQuery(unreadQuery).data ?? 0;
  const label = (page: Page) => (page === "todos" && unread > 0 ? `${t("nav.pages.todos")} (${unread})` : t(`nav.pages.${page}`));
  const groups = nav(app?.appId).map((group) => ({
    title: group.title && t(`nav.groups.${group.title}`),
    head: group.title === "app" && app && !hosted && <AppSwitcher current={app} />,
    items: group.items.map((item) => ({ to: item.path, search: search(item.path), label: label(item.label), icon: item.icon, active: within(pathname, item.path) })),
  }));
  return <Sidebar tagline={t("nav.tagline")} groups={groups} />;
}
