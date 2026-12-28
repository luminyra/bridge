import type { Module } from "@luminyra/console/embed";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { type Shown, useServices } from "@/context/services";
import { useSession } from "@/context/session";
import { isKeeper, kept, type KeeperName, keepers, maySetUp, type Standing } from "@/lib/keepers";

// Kept is a service that has settings of apps, with the apps it has.
export interface Kept extends Omit<Shown, "name" | "error"> {
  name: KeeperName;
  allowed: boolean;
  legacyTill: boolean;
  apps?: Record<string, Standing>;
  error: Error | null;
  retry?: () => void;
}

// Keep a service in the coverage total while its access is unknown. Only an
// open service can be asked for its apps, and only a confirmed list allows setup.
export function useKept(): Kept[] {
  const { config } = useSession();
  const client = useQueryClient();
  const services = useServices().flatMap((s) => (s.standing !== "apart" && isKeeper(s.name) ? [{ ...s, name: s.name }] : []));
  const lists = useQueries({
    queries: services.map((s) => ({
      queryKey: ["kept", s.name], queryFn: () => kept(config, s.name), enabled: s.standing === "open", staleTime: 60_000,
    })),
  });
  return services.map((s, i) => {
    const open = s.standing === "open";
    const list = lists[i];
    const data = open && !list.error ? list.data : undefined;
    const error = open ? list.error : s.error;
    const who = client.getQueryData<{ who?: unknown } | null>(["who", s.name]);
    return {
      ...s, error,
      apps: data?.apps,
      legacyTill: data?.legacyTill === true,
      allowed: !!data && maySetUp(s.name, who?.who),
      retry: error ? () => { void client.refetchQueries({ queryKey: [open ? "kept" : "who", s.name], exact: true }, { cancelRefetch: false }); } : undefined,
    };
  });
}

// useReread has everything read again after an app was set up, by the consoles
// too, each of which remembers the apps it knows.
export function useReread(): () => Promise<void> {
  const client = useQueryClient();
  return useCallback(async () => {
    const consoles = (Object.keys(keepers) as KeeperName[]).map((name) => client.getQueryData<Module>(["module", name])?.refresh());
    await Promise.all([client.invalidateQueries({ predicate: (q) => !["config", "ward-callback", "module", "renewed"].includes(String(q.queryKey[0])) }), ...consoles]);
  }, [client]);
}
