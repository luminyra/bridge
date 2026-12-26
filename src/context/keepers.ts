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
  apps?: Record<string, Standing>;
  error: Error | null;
}

// useKept are those services that are open to the operator.
export function useKept(): Kept[] {
  const { config } = useSession();
  const open = useServices().flatMap((s) => (s.standing === "open" && isKeeper(s.name) ? [{ ...s, name: s.name }] : []));
  const lists = useQueries({ queries: open.map((s) => ({ queryKey: ["kept", s.name], queryFn: () => kept(config, s.name), staleTime: 60_000 })) });
  // Who they are there was asked for the rail (context/services).
  const who = useQueries({ queries: open.map((s) => ({ queryKey: ["who", s.name], enabled: false })) });
  return open.map((s, i) => ({ ...s, allowed: maySetUp(s.name, (who[i].data as { who?: unknown } | undefined)?.who), apps: lists[i].data, error: lists[i].data ? null : lists[i].error }));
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
