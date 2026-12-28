import { type Host, HostContext } from "@luminyra/console/embed";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo } from "react";

import { useApps } from "@/context/apps";
import { useSession } from "@/context/session";
import { takeProbe, useServices } from "@/context/services";
import { useRows } from "@/hooks/use-rows";
import { sessionOf } from "@/lib/sessions";
import type { Name } from "@/places";
import { history } from "@/router";

// PanelContext is where in the sidebar the open console lists its pages.
export const PanelContext = createContext<HTMLElement | null>(null);

// Embedding is what deck offers a service's console that it draws.
export function Embedding({ name, children }: { name: Name; children: ReactNode }) {
  const { config, signOut } = useSession();
  const { app, pick, list } = useApps();
  const cache = useQueryClient();
  const services = useServices();
  const panel = useContext(PanelContext);
  const rows = useRows();
  const host = useMemo<Host>(() => ({
    history, base: `/${name}`, app, pickApp: pick, appDirectory: { apps: list }, panel, rows, signOut,
    recentScope: () => {
      const session = sessionOf(config, name);
      const { iss, sub, aud } = session.claims();
      return sub ? JSON.stringify([iss, aud, sub, session.revision(), name, app]) : undefined;
    },
    probe: <T,>(path: string) => takeProbe<T>(cache, name, path),
    canOpen: (target) => services.some((s) => s.name === target && s.standing === "open"),
  }), [config, name, app, pick, list, panel, rows, signOut, cache, services]);
  return <HostContext value={host}>{children}</HostContext>;
}
