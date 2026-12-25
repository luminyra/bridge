import { type Host, HostContext } from "@luminyra/console/embed";
import { createContext, type ReactNode, useContext, useMemo } from "react";

import { useApps } from "@/context/apps";
import { useSession } from "@/context/session";
import { useRows } from "@/hooks/use-rows";
import type { Name } from "@/places";
import { history } from "@/router";

// PanelContext is where in the sidebar the open console lists its pages.
export const PanelContext = createContext<HTMLElement | null>(null);

// Embedding is what bridge offers a service's console that it draws.
export function Embedding({ name, children }: { name: Name; children: ReactNode }) {
  const { signOut } = useSession();
  const { app, pick } = useApps();
  const panel = useContext(PanelContext);
  const rows = useRows();
  const host = useMemo<Host>(() => ({ history, base: `/${name}`, app, pickApp: pick, panel, rows, signOut }), [name, app, pick, panel, rows, signOut]);
  return <HostContext value={host}>{children}</HostContext>;
}
