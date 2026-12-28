import type { HostRows } from "@luminyra/console/embed";
import { useCallback } from "react";
import { AppWindow, UserSearch } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { useServices, useWard } from "@/context/services";
import { useGo } from "@/hooks/use-go";
import { workspacePages } from "@/lib/workspace-pages";
import { serviceGroups, serviceKeywords } from "@/lib/navigation";

// useRows are deck's rows in every command menu, its own and the consoles':
// its pages, the services, a user by what was typed, and the apps to pick.
export function useRows(): (typed: string) => HostRows[] {
  const { t } = useTranslation();
  const services = useServices();
  const ward = useWard();
  const { registrations: list, app, choose } = useApps();
  const go = useGo();
  return useCallback(
    (typed: string) => [
      {
        heading: t("nav.home"),
        rows: workspacePages(services, ward).map(({ to, label, value, keywords, icon }) => ({
          value, title: t(label), keywords, icon, runs: () => go(to),
        })),
      },
      ...serviceGroups(services).map(({ group, services }) => ({
        heading: t(`nav.groups.${group}`),
        rows: services.map((s) => ({
          value: `service ${s.name}`,
          title: t(`services.${s.name}.name`),
          sub: s.name,
          keywords: serviceKeywords(s.name),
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
