import { type Host, HostContext } from "@luminyra/console/embed";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { useSession } from "@/context/session";
import { takeProbe, useServices, useWard } from "@/context/services";
import { useRows } from "@/hooks/use-rows";
import { consoleClientIds } from "@/lib/app-directory";
import { sessionOf } from "@/lib/sessions";
import { showServiceCode } from "@/lib/text";
import type { Name } from "@/places";
import { history } from "@/router";

// PanelContext is where the open console lists its pages above the content.
export const PanelContext = createContext<HTMLElement | null>(null);

// Embedding is what deck offers a service's console that it draws.
export function Embedding({ name, children }: { name: Name; children: ReactNode }) {
  const { config, signOut } = useSession();
  const { list, error, loading, app, pick, audience, setAudience, isInternal } = useApps();
  const cache = useQueryClient();
  const services = useServices();
  const ward = useWard();
  const clients = useMemo(() => consoleClientIds(config), [config]);
  const panel = useContext(PanelContext);
  const rows = useRows();
  const { t, i18n } = useTranslation();
  const serviceLabel = showServiceCode(i18n) ? name : t(`services.${name}.name`);
  const host = useMemo<Host>(() => ({
    history, serviceLabel, base: `/${name}`, app, pickApp: pick, panel, pageNavigation: "horizontal", rows, signOut,
    appDirectory: { apps: ward && error ? [] : list, issuer: config.issuer, isConsoleClient: id => clients.has(id), complete: !!ward && !loading && !error, audience, setAudience, isInternal },
    refreshApps: () => cache.invalidateQueries({ queryKey: ["apps"], exact: true }),
    recentScope: () => {
      const session = sessionOf(config, name);
      const { iss, sub, aud } = session.claims();
      return sub ? JSON.stringify([iss, aud, sub, session.revision(), name, app]) : undefined;
    },
    probe: <T,>(path: string) => takeProbe<T>(cache, name, path),
    canOpen: (target) => services.some((s) => s.name === target && s.standing === "open"),
  }), [config, clients, name, serviceLabel, app, list, loading, error, ward, pick, audience, setAudience, isInternal, panel, rows, signOut, cache, services]);
  return <HostContext value={host}>{children}</HostContext>;
}
