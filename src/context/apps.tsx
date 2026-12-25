import { useAppProfiles } from "@luminyra/console/lib/apps";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";

import { useModules, useServices, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { type App, apps as appsOfWard } from "@/lib/ward-api";

// The app that the pages are about, "" for every app, is picked here and kept
// in the browser.

const key = "bridge.app";

export interface Apps {
  // list is every app, by age; ward has them, or the services that the
  // operator may open when ward refuses them.
  list: App[];
  loading: boolean;
  app: string;
  current?: App;
  pick: (app: string) => void;
}

const AppsContext = createContext<Apps | null>(null);

function read(): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function AppsProvider({ children }: { children: ReactNode }) {
  const { config } = useSession();
  const ward = useWard();
  const services = useServices();
  const client = useQueryClient();
  const modules = useModules();
  const [picked, setPicked] = useState(read);
  const ofWard = useQuery({ queryKey: ["apps"], queryFn: () => appsOfWard(config), enabled: ward === true, staleTime: 60_000 });
  // Where ward does not say, the services' consoles name those they serve.
  const others = useQueries({
    queries: services
      .filter((s) => s.of === "app" && s.standing === "open")
      .map((s) => ({
        queryKey: ["apps", s.name],
        queryFn: async (): Promise<App[]> => ((await (await client.ensureQueryData(modules(s))).apps?.()) ?? []).map(({ id, name }) => ({ appId: id, name, createTime: "", poolId: id, iconUrl: "" })),
        enabled: ward === false,
        staleTime: 60_000,
      })),
    combine: (all) => ({ apps: all.flatMap((o) => o.data ?? []), loading: all.some((o) => o.isLoading) }),
  });
  // Anyone may read their names and icons at ward.
  const profiles = useAppProfiles(ward === false ? config.issuer : undefined, others.apps.map((a) => a.appId));
  const list = useMemo(
    () => ofWard.data ?? [...new Map(others.apps.map((a) => [a.appId, { ...a, name: profiles.get(a.appId)?.name || a.name, iconUrl: profiles.get(a.appId)?.icon_url ?? "" }])).values()],
    [ofWard.data, others.apps, profiles],
  );
  const loading = ward !== false && ofWard.isPending ? true : others.loading;
  // One that is gone, or that somebody else picked in this browser.
  const app = picked && (loading || list.some((a) => a.appId === picked)) ? picked : "";
  const pick = useCallback((next: string) => {
    setPicked(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Without storage the pick lasts as long as the page.
    }
  }, []);
  const value = useMemo(() => ({ list, loading, app, current: list.find((a) => a.appId === app), pick }), [list, loading, app, pick]);
  return <AppsContext value={value}>{children}</AppsContext>;
}

export function useApps(): Apps {
  const apps = useContext(AppsContext);
  if (!apps) throw new Error("useApps must be used within an AppsProvider");
  return apps;
}
