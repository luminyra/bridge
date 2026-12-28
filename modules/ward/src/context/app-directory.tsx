import { type Host, useHost } from "@luminyra/console/embed";
import { type AppAudience, wardConsoleAppId } from "@luminyra/console/lib/app-audience";
import { createContext, type ReactNode, useContext, useState } from "react";

import { useSession } from "@/context/session";
import type { App } from "@/lib/api";

type Directory = NonNullable<Host["appDirectory"]>;
const DirectoryContext = createContext<Directory | null>(null);

// A standalone Ward knows its own client and the reserved console ID. Deck
// additionally knows the clients configured for the other services.
export function AppDirectoryProvider({ children }: { children: ReactNode }) {
  const host = useHost();
  const { config } = useSession();
  const [audience, setAudience] = useState<AppAudience>("external");
  return <DirectoryContext value={host?.appDirectory ?? {
    audience, setAudience, isInternal: id => id === wardConsoleAppId || id === config.client_id,
  }}>{children}</DirectoryContext>;
}

export function useAppDirectory() {
  const directory = useContext(DirectoryContext);
  if (!directory) throw new Error("Missing AppDirectoryProvider");
  return {
    ...directory,
    visible: (app: App) => directory.isInternal(app.appId) === (directory.audience === "internal"),
  };
}
