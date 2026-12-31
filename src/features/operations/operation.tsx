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
import { groupOf } from "@/lib/navigation";
import { serviceClient, type Api, type Change } from "@/lib/service-client";
export type { Api } from "@/lib/service-client";

type Name = "atoll" | "isle" | "crew" | "tide" | "tug" | "pier";
export type OperationContext = {
  api: Api;
  connection: Connection;
  probe: (path: string) => Promise<unknown> | undefined;
  zh: boolean;
};
type Actions = OperationContext & { refresh: () => Promise<void> };
interface Operation<T> {
  load: (context: OperationContext) => Promise<T>;
  figures: (data: T, zh: boolean) => HomeFigure[];
  View: ComponentType<Actions & { data: T }>;
}

export const polling = (summary: boolean) => ({ staleTime: 10_000, refetchInterval: summary ? false : 30_000, retry: false }) as const;

// Most operation pages and their cards use a single snapshot.
export function operation<T>(name: Name, { load, figures, View }: Operation<T>): Module {
  const useData = (context: OperationContext, summary: boolean) => useQuery({
    queryKey: ["operations", name], queryFn: () => load(context), ...polling(summary),
  });
  return operationFrame(name, {
    Home(context) {
      const { zh } = context;
      const { t } = useTranslation();
      const { data, error } = useData(context, true);
      return <HomeBody loading={!data} error={error} figures={data ? figures(data, zh) : []} count={0} done={t(`services.${name}.about`)} />;
    },
    View(props) {
      const { data, error } = useData(props, false);
      // A failed refresh keeps what was read, and whatever is open in it.
      if (!data) return error ? <ErrorAlert error={error} /> : <Skeleton className="h-52 rounded-xl" />;
      return <div className="grid min-w-0 gap-5">{error && <ErrorAlert error={error} />}<View data={data} {...props} /></div>;
    },
  });
}

// Deck owns the frame even when the sections need independent queries.
export function operationFrame(name: Name, { Home, View }: { Home: ComponentType<OperationContext>; View: ComponentType<Actions> }): Module {
  let api: Api;
  let connection: Connection;
  const queryKey = ["operations", name];
  function useFrame() {
    const { t, i18n } = useTranslation();
    const cache = useQueryClient();
    const read: Api = <R,>(path: string, change?: Change) =>
      (!change ? takeProbe<R>(cache, name, path) : undefined) ?? api<R>(path, change);
    const probe = (path: string) => takeProbe(cache, name, path);
    return { api: read, connection, probe, t, zh: i18n.language.startsWith("zh") };
  }

  return {
    name,
    async connect(next) {
      connection = next;
      api = serviceClient(next);
    },
    // App provisioning does not affect these platform services.
    async refresh() {},
    Home() {
      const { t: _t, ...context } = useFrame();
      return <Home {...context} />;
    },
    View() {
      const { t, ...context } = useFrame();
      const { zh } = context;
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
          <View {...context} refresh={refresh} />
        </>
      );
    },
  };
}
