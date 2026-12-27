import type { Module } from "@luminyra/console/embed";
import { SessionOver } from "@luminyra/console/lib/ward";
import { queryOptions, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useSession } from "@/context/session";
import { call, CallError } from "@/lib/call";
import type { Config } from "@/lib/config";
import { providerOf, sessionOf } from "@/lib/sessions";
import type { Name } from "@/places";
import { type Service, services, whoPath } from "@/services";

// How a service stands with the operator: asking; open to them; apart, which
// asks for a sign-in of its own when it is opened; or failed, when it did not
// say. One that refuses them is not listed at all.
export type Standing = "asking" | "open" | "apart" | "failed";

export interface Shown extends Service {
  standing: Standing;
  error: Error | null;
}

const refused = (e: unknown) => e instanceof CallError && e.status === 403;

// Who is the operator at a service: null when they may not use its console, and
// over when the session that the service has of its own has ended.
type Who = { who: unknown } | { over: true } | null;

// whoQuery asks a service who the operator is there. The end of a session of
// the service's own is no error here, as it says nothing of deck's.
const whoQuery = (config: Config, { name, may }: Service, enabled: boolean) =>
  queryOptions({
    queryKey: ["who", name],
    queryFn: () =>
      call<unknown>(config, name, whoPath(name)).then(
        (who): Who => (may && !may(who) ? null : { who }),
        (e: unknown): Who => {
          if (refused(e)) return null;
          if (!config.services[name]?.client_id || !(e instanceof CallError) || !e.over) throw e;
          sessionOf(config, name).forget();
          return { over: true };
        },
      ),
    enabled,
    staleTime: 5 * 60_000,
  });

// useServices are the services that are configured, have a console here and do
// not refuse the operator.
export function useServices(): Shown[] {
  const { config } = useSession();
  const here = services.filter((s) => config.services[s.name]);
  const answers = useQueries({ queries: here.map((s) => whoQuery(config, s, sessionOf(config, s.name).signedIn())) });
  return here.flatMap((s, i): Shown[] => {
    const { data, error, isEnabled } = answers[i];
    if (data === null) return [];
    const over = !!data && "over" in data;
    return [{ ...s, error: data ? null : error, standing: over || (!data && !isEnabled) ? "apart" : data ? "open" : error ? "failed" : "asking" }];
  });
}

// useWard says whether ward is here to ask about apps and users; undefined
// while that is not known.
export function useWard(): boolean | undefined {
  const { config } = useSession();
  const ward = services.find((s) => s.name === "ward")!;
  const asked = !!config.services.ward && sessionOf(config, "ward").signedIn();
  const q = useQuery(whoQuery(config, ward, asked));
  return asked && q.isPending ? undefined : !!q.data && !("over" in q.data);
}

// How long after a renewed token a refusal is the service's own doing.
const again = 30_000;
const renewed = new Map<Name, number>();

// useModules gives the query that loads a service's console and connects it,
// once.
export function useModules() {
  const { config, expired } = useSession();
  const client = useQueryClient();
  return useCallback(
    ({ name, load }: Service) => {
      const anew = () => client.setQueryData<number>(["renewed", name], (n = 0) => n + 1);
      // A token refused before its time was revoked, or the service forgot
      // whom it knew: another one settles it, or tells that the session is
      // over. The console is then drawn anew, and reads again what failed.
      const refusedToken = async (target: Name = name) => {
        if (performance.now() - (renewed.get(target) ?? -again) < again) return;
        renewed.set(target, performance.now());
        const session = sessionOf(config, target);
        try {
          await session.renewed();
          anew();
        } catch (e) {
          if (!(e instanceof SessionOver)) return;
          if (!config.services[target]?.client_id) return expired();
          session.forget();
          client.setQueryData<Who>(["who", target], { over: true });
        }
      };
      return queryOptions({
        queryKey: ["module", name],
        queryFn: async (): Promise<Module> => {
          const { default: module } = await load();
          const session = () => sessionOf(config, name);
          await module.connect({
            server: config.services[name]!.server,
            bearer: () => session().bearer(),
            // A session that others share is not for one console to switch.
            ...(config.services[name]!.client_id && { actFor: (organization: string) => session().actFor(organization) }),
            ward: providerOf(config, name),
            expired: () => void refusedToken(),
            // Fleet can inspect plugin access using Berth's own Ward app.
            ...(name === "fleet" && config.services.berth && {
              berth: {
                server: config.services.berth.server,
                signedIn: () => sessionOf(config, "berth").signedIn(),
                bearer: () => sessionOf(config, "berth").bearer(),
                expired: () => void refusedToken("berth"),
              },
            }),
          });
          return module;
        },
        staleTime: Infinity,
        gcTime: Infinity,
        structuralSharing: false,
        retry: false,
      });
    },
    [client, config, expired],
  );
}

export const useModule = (service: Service) => useQuery(useModules()(service));

// useRenewals counts how often a service's session was renewed for a token it
// refused, to draw its console anew.
export function useRenewals(name: Name): number {
  return useQuery({ queryKey: ["renewed", name], queryFn: () => 0, initialData: 0, staleTime: Infinity, gcTime: Infinity }).data;
}

// useByName finds a service of those shown.
export function useByName(name: string): Shown | undefined {
  const all = useServices();
  return useMemo(() => all.find((s) => s.name === name), [all, name]);
}
