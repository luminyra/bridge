import type { HostRows } from "@luminyra/console/embed";
import { useCallback } from "react";
import { AppWindow, Blocks, LayoutDashboard, LayoutGrid, UserSearch } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { useServices, useWard } from "@/context/services";
import { useGo } from "@/hooks/use-go";
import { isKeeper } from "@/lib/keepers";
import { serviceGroups } from "@/lib/navigation";

// useRows are deck's rows in every command menu, its own and the consoles':
// its pages, the services, a user by what was typed, and the apps to pick.
export function useRows(): (typed: string) => HostRows[] {
  const { t } = useTranslation();
  const services = useServices();
  const ward = useWard();
  const { list, app, choose } = useApps();
  const go = useGo();
  return useCallback(
    (typed: string) => [
      {
        heading: t("nav.home"),
        rows: [
          { value: "home", title: t("nav.pages.home"), keywords: ["home"], icon: LayoutDashboard, runs: () => go("/") },
          { value: "directory", title: t("nav.directory"), keywords: ["services", "directory"], icon: Blocks, runs: () => go("/services") },
          ...(ward || services.some((s) => isKeeper(s.name)) ? [{ value: "apps", title: t("nav.pages.apps"), keywords: ["apps"], icon: LayoutGrid, runs: () => go("/apps") }] : []),
        ],
      },
      ...serviceGroups(services).map(({ group, services }) => ({
        heading: t(`nav.groups.${group}`),
        rows: services.map((s) => ({
          value: `service ${s.name}`,
          title: t(`services.${s.name}.name`),
          sub: s.name,
          keywords: [s.name, t(`nav.groups.${group}`), ...(s.name === "ward" ? ["IAM", t("apps.users")] : [])],
          icon: s.icon,
          runs: () => go(`/${s.name}`),
        })),
      })),
      ...(typed && list.length ? [{ heading: t("apps.pick"), rows: [...(app ? [{ value: "every app", title: t("apps.every"), icon: AppWindow, runs: () => choose("") }] : []), ...list.filter((a) => a.appId !== app).map((a) => ({ value: `app ${a.appId}`, title: a.name, sub: a.appId, keywords: [a.appId], icon: AppWindow, runs: () => choose(a.appId) }))] }] : []),
      ...(typed && ward ? [{ heading: t("nav.pages.people"), rows: [{ value: `person ${typed}`, title: t("people.lookUp", { query: typed }), sub: t("people.by"), icon: UserSearch, runs: () => go(`/people?q=${encodeURIComponent(typed)}`) }] }] : []),
    ],
    [t, services, ward, list, app, choose, go],
  );
}
