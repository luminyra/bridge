import { Crumbs } from "@luminyra/console/crumbs";
import { type Connection, HomeBody, type HomeFigure, type Module } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { SessionOver } from "@luminyra/console/lib/ward";
import { PageHeader } from "@luminyra/console/page-header";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";

import { i18n } from "@/lib/text";

type Change = { method: "POST" | "DELETE"; body?: unknown; idempotencyKey?: string };
export type Api = <T>(path: string, change?: Change) => Promise<T>;

function client(connection: Connection): Api {
  return async <T,>(path: string, change?: Change) => {
    const url = new URL(path.replace(/^\//, ""), connection.server);
    if (!url.href.startsWith(connection.server)) throw new Error("Invalid service path");
    const token = await connection.bearer().catch((error: unknown) => {
      if (error instanceof SessionOver) connection.expired();
      throw error;
    });
    const headers = new Headers({ Authorization: `Bearer ${token}`, "Accept-Language": i18n.language });
    if (change?.idempotencyKey) headers.set("Idempotency-Key", change.idempotencyKey);
    if (change?.body) headers.set("Content-Type", "application/json");
    const res = await fetch(url, {
      headers, method: change?.method, body: JSON.stringify(change?.body),
      credentials: "omit", redirect: "error", cache: "no-store",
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
  function useData() {
    const { t, i18n } = useTranslation();
    const query = useQuery({ queryKey, queryFn: () => load(api), refetchInterval: 30_000, retry: false });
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
      const { data, error, zh, t } = useData();
      return <HomeBody loading={!data} error={error} figures={data ? figures(data, zh) : []} count={0} done={t(`services.${name}.about`)} />;
    },
    View() {
      const { data, error, isFetching, zh, t } = useData();
      const cache = useQueryClient();
      const refresh = () => cache.invalidateQueries({ queryKey });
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
