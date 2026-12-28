import type { Module } from "@luminyra/console/embed";
import { SessionOver } from "@luminyra/console/lib/ward";
import { type QueryClient, queryOptions, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useSession } from "@/context/session";
import { call, CallError } from "@/lib/call";
import type { Config } from "@/lib/config";
import { endService, providerOf, sessionOf, signedIn } from "@/lib/sessions";
import { i18n } from "@/lib/text";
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
          if (config.services[name]?.client_id && e instanceof CallError && e.over) return { over: true };
          if (refused(e)) return null;
          throw e;
        },
      ),
    enabled,
    staleTime: 5 * 60_000,
  });

// Some access checks already return the first page of data. Share a fresh or
// in-flight read once within this tab's QueryClient. Subsequent reads (including
// a refresh after a write) always use the service's own request.
const consumed = new WeakSet<object>();

export function takeProbe<T>(client: QueryClient, name: Name, path: string): Promise<T> | undefined {
  if (path !== whoPath(name)) return;
  const query = client.getQueryCache().find<Who>({ queryKey: ["who", name], exact: true });
  if (!query || consumed.has(query)) return;
  consumed.add(query);
  const { status, data, dataUpdatedAt, isInvalidated } = query.state;
  if (isInvalidated) return;
  if (status === "pending") {
    // fetch joins a request already running, or starts the same query if the
    // module rendered just before the service rail subscribed.
    return query.fetch().then((answer) => {
      if (!answer) throw new CallError(403, i18n.t("services.forbidden"));
      if ("over" in answer) throw new CallError(403, i18n.t("services.sessionOver"), true);
      return answer.who as T;
    });
  }
  if (status === "success" && data && "who" in data && Date.now() - dataUpdatedAt < 10_000) return Promise.resolve(data.who as T);
}

// useServices are the services that are configured, have a console here and do
// not refuse the operator.
export function useServices(): Shown[] {
  const { config } = useSession();
  const here = services.filter((s) => config.services[s.name]);
  const shared = signedIn(config);
  const answers = useQueries({ queries: here.map((s) => whoQuery(config, s, config.services[s.name]?.client_id ? signedIn(config, s.name) : shared)) });
  return here.flatMap((s, i): Shown[] => {
    const { data, error, isEnabled } = answers[i];
    if (isEnabled && data === null) return [];
    const over = !!data && "over" in data;
    const standing = !isEnabled ? "apart" : error ? "failed" : over ? "apart" : data ? "open" : "asking";
    return [{ ...s, error: standing === "failed" ? error : null, standing }];
  });
}

// useWard says whether ward is here to ask about apps and users; undefined
// while that is not known.
export function useWard(): boolean | undefined {
  const { config } = useSession();
  const ward = services.find((s) => s.name === "ward")!;
  const asked = !!config.services.ward && signedIn(config, "ward");
  const q = useQuery(whoQuery(config, ward, asked));
  return asked && q.isPending ? undefined : asked && !q.error && !!q.data && !("over" in q.data);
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
      // Expiration can happen before an HTTP request, when bearer refreshes.
      // Only a refusal of a token that was actually sent needs another renewal.
      const ended = (target: Name) => config.services[target]?.client_id ? endService(config, target) : expired();
      const bearer = async (target: Name) => {
        try {
          return await sessionOf(config, target).bearer();
        } catch (error) {
          if (error instanceof SessionOver) ended(target);
          throw error;
        }
      };
      // A token refused before its time was revoked, or the service forgot
      // whom it knew: another one settles it, or tells that the session is
      // over. The console is then drawn anew, and reads again what failed.
      const refusedToken = async (target: Name = name) => {
        if (!signedIn(config, target) || performance.now() - (renewed.get(target) ?? -again) < again) return;
        renewed.set(target, performance.now());
        const session = sessionOf(config, target);
        try {
          await session.renewed();
          anew();
        } catch (e) {
          if (e instanceof SessionOver) ended(target);
        }
      };
      return queryOptions({
        queryKey: ["module", name],
        queryFn: async (): Promise<Module> => {
          const { default: module } = await load();
          const session = () => sessionOf(config, name);
          await module.connect({
            server: config.services[name]!.server,
            bearer: () => bearer(name),
            // A session that others share is not for one console to switch.
            ...(config.services[name]!.client_id && { actFor: (organization: string) => session().actFor(organization) }),
            ward: providerOf(config, name),
            expired: () => void refusedToken(),
            ...(name === "weir" && { publicURL: config.services.weir?.public_url }),
            // Fleet can inspect plugin access using Berth's own Ward app.
            ...(name === "fleet" && config.services.berth && {
              berth: {
                server: config.services.berth.server,
                signedIn: () => signedIn(config, "berth"),
                bearer: () => bearer("berth"),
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
