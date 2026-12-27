import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Connection, type HomeFigure, type Module } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { PageHeader } from "@luminyra/console/page-header";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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

interface Operation<T> {
  load: (api: Api) => Promise<T>;
  figures: (data: T, zh: boolean) => HomeFigure[];
  View: ComponentType<{ data: T; api: Api; zh: boolean; refresh: () => Promise<void> }>;
}

// Deck owns the frame for services that expose an API without a separate web app.
export function operation<T>(name: "atoll" | "isle" | "crew" | "tide" | "tug", { load, figures, View }: Operation<T>): Module {
  let api: Api;
  const queryKey = ["operations", name];
  function useData(summary = false) {
    const { t, i18n } = useTranslation();
    const cache = useQueryClient();
    const read: Api = <R,>(path: string, change?: Change) =>
      (!change ? takeProbe<R>(cache, name, path) : undefined) ?? api<R>(path, change);
    const query = useQuery({
      queryKey, queryFn: () => load(read), staleTime: 10_000,
      refetchInterval: summary ? false : 30_000, retry: false,
    });
    return { ...query, t, zh: i18n.language.startsWith("zh") };
  }

  return {
    name,
    async connect(connection) {
      api = client(connection);
    },
    // App provisioning does not affect these platform services.
    async refresh() {},
    Home() {
      const { data, error, zh, t } = useData(true);
      return <HomeBody loading={!data} error={error} figures={data ? figures(data, zh) : []} count={0} done={t(`services.${name}.about`)} />;
    },
    View() {
      const { data, error, isFetching, zh, t } = useData();
      const cache = useQueryClient();
      const refresh = async () => {
        await cache.invalidateQueries({ queryKey });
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
            <Button variant="outline" disabled={isFetching} onClick={() => void refresh()}>
              <RefreshCw className={isFetching ? "animate-spin" : undefined} />{zh ? "刷新" : "Refresh"}
            </Button>
          } />
          {error ? <ErrorAlert error={error} /> : data ? <View data={data} api={api} zh={zh} refresh={refresh} /> : <Skeleton className="h-52 rounded-xl" />}
        </>
      );
    },
  };
}
