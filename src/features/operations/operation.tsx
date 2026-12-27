import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Connection, type HomeFigure, type Module } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { PageHeader } from "@luminyra/console/page-header";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";

import { takeProbe } from "@/context/services";
import { i18n } from "@/lib/text";

type Change = { method: "POST" | "DELETE"; body?: unknown; idempotencyKey?: string };
export type Api = <T>(path: string, change?: Change) => Promise<T>;

function client(connection: Connection): Api {
  return async <T,>(path: string, change?: Change) => {
    const url = new URL(path.replace(/^\//, ""), connection.server);
    if (!url.href.startsWith(connection.server)) throw new Error("Invalid service path");
    const token = await connection.bearer();
    const headers = new Headers({ Authorization: `Bearer ${token}`, "Accept-Language": i18n.language });
    if (change?.idempotencyKey) headers.set("Idempotency-Key", change.idempotencyKey);
    if (change?.body) headers.set("Content-Type", "application/json");
    const res = await fetch(url, {
      headers, method: change?.method, body: JSON.stringify(change?.body),
      credentials: "omit", redirect: "error", cache: "no-store",
      signal: change ? undefined : AbortSignal.timeout(20_000),
    });
    if (res.status === 401) connection.expired();
    if (!res.ok) {
      const problem = await res.json().catch(() => null);
      const message = problem?.detail || problem?.title || problem?.error || i18n.t("services.answered", { status: res.status });
      throw new Error(String(message).slice(0, 300));
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  };
}

type Name = "atoll" | "isle" | "crew" | "tide" | "tug";
type Context = { api: Api; zh: boolean };
type Actions = Context & { refresh: () => Promise<void> };
interface Operation<T> {
  load: (api: Api) => Promise<T>;
  figures: (data: T, zh: boolean) => HomeFigure[];
  View: ComponentType<Actions & { data: T }>;
}

export const polling = (summary: boolean) => ({ staleTime: 10_000, refetchInterval: summary ? false : 30_000, retry: false }) as const;

// Most operation pages and their cards use a single snapshot.
export function operation<T>(name: Name, { load, figures, View }: Operation<T>): Module {
  const useData = (read: Api, summary: boolean) => useQuery({
    queryKey: ["operations", name], queryFn: () => load(read), ...polling(summary),
  });
  return operationFrame(name, {
    Home({ api, zh }) {
      const { t } = useTranslation();
      const { data, error } = useData(api, true);
      return <HomeBody loading={!data} error={error} figures={data ? figures(data, zh) : []} count={0} done={t(`services.${name}.about`)} />;
    },
    View(props) {
      const { data, error } = useData(props.api, false);
      return error ? <ErrorAlert error={error} /> : data ? <View data={data} {...props} /> : <Skeleton className="h-52 rounded-xl" />;
    },
  });
}

// Deck owns the frame even when the sections need independent queries.
export function operationFrame(name: Name, { Home, View }: { Home: ComponentType<Context>; View: ComponentType<Actions> }): Module {
  let api: Api;
  const queryKey = ["operations", name];
  function useFrame() {
    const { t, i18n } = useTranslation();
    const cache = useQueryClient();
    const read: Api = <R,>(path: string, change?: Change) =>
      (!change ? takeProbe<R>(cache, name, path) : undefined) ?? api<R>(path, change);
    return { read, t, zh: i18n.language.startsWith("zh") };
  }

  return {
    name,
    async connect(connection) {
      api = client(connection);
    },
    // App provisioning does not affect these platform services.
    async refresh() {},
    Home() {
      const { read, zh } = useFrame();
      return <Home api={read} zh={zh} />;
    },
    View() {
      const { read, zh, t } = useFrame();
      const isFetching = useIsFetching({ queryKey }) > 0;
      const cache = useQueryClient();
      const refresh = async (all = false) => {
        await cache.invalidateQueries({ queryKey: name === "atoll" && !all ? [...queryKey, "leases"] : queryKey });
        // Both views read the same leases, possibly under separate identities.
        if (name === "atoll") {
          await cache.invalidateQueries({ queryKey: ["who", "isle"], refetchType: "none" });
          await cache.invalidateQueries({ queryKey: ["operations", "isle"] });
        }
      };
      const title = t(`services.${name}.name`);
      return (
        <>
          <Crumbs items={[{ label: t("nav.groups.operations") }, { label: title }]} />
          <PageHeader title={title} description={t(`services.${name}.about`)} actions={
            <Button variant="outline" disabled={isFetching} onClick={() => void refresh(true)}>
              <RefreshCw className={isFetching ? "animate-spin" : undefined} />{zh ? "刷新" : "Refresh"}
            </Button>
          } />
          <View api={read} zh={zh} refresh={refresh} />
        </>
      );
    },
  };
}
