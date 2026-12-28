import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type HomeFigure, type Module } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { PageHeader } from "@luminyra/console/page-header";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";

import { takeProbe } from "@/context/services";
import { groupOf } from "@/lib/navigation";
import { serviceClient, type Api, type Change } from "@/lib/service-client";
export type { Api } from "@/lib/service-client";

type Name = "atoll" | "isle" | "crew" | "tide" | "tug" | "pier";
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
      api = serviceClient(connection);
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
          <Crumbs items={[{ label: t(`nav.groups.${groupOf[name]}`) }, { label: title }]} />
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
