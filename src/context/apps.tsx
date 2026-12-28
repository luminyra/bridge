import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import type { AppAudience } from "@luminyra/console/lib/app-audience";
import { useAppProfiles } from "@luminyra/console/lib/apps";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMatch, useNavigate } from "@tanstack/react-router";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { takeProbe, useModules, useServices, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { CallError } from "@/lib/call";
import { consoleClientIds } from "@/lib/app-directory";
import { endService } from "@/lib/sessions";
import { type App, apps as appsOfWard } from "@/lib/ward-api";
import { unsaved } from "@/router";

// The app that the pages are about, "" for every app, is picked here and kept
// in the browser.

const key = "deck.app";

export interface Apps {
  // list is every app, by age; ward has them, or the services that the
  // operator may open when ward refuses them.
  list: App[];
  // Only the directory and app pickers use the audience filter.
  visible: App[];
  // Console sign-in clients are managed in Ward. Deck opens the service itself.
  registrations: App[];
  audience: AppAudience;
  setAudience: (audience: AppAudience) => void;
  isInternal: (appId: string) => boolean;
  loading: boolean;
  // error identifies sources that could not list their apps, even if other
  // services could still provide some of them.
  error: Error | null;
  app: string;
  current?: App;
  // pick is for a page that is of an app already. choose is for the operator:
  // the open page goes away with the app that it is of, so it asks first where
  // something that was typed there is not saved.
  pick: (app: string) => void;
  choose: (app: string) => void;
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
  const { t } = useTranslation();
  const { config } = useSession();
  const ward = useWard();
  const services = useServices();
  const client = useQueryClient();
  const modules = useModules();
  const [picked, setPicked] = useState(read);
  const [audience, setAudience] = useState<AppAudience>("external");
  const consoleIds = useMemo(() => consoleClientIds(config), [config]);
  const isInternal = useCallback((id: string) => consoleIds.has(id) || !!config.internal_app_ids?.includes(id), [consoleIds, config.internal_app_ids]);
  // unheard is an app that a service's console picked and that the list did not
  // have: one just made there, which the list has once it is read again, or one
  // that ward does not know. That one stays picked too, or the console, whose
  // page is of it, would pick it for ever.
  const [unheard, setUnheard] = useState("");
  const ofWard = useQuery({ queryKey: ["apps"], queryFn: () => appsOfWard(config, takeProbe(client, "ward", "/v1/apps")), enabled: ward === true, staleTime: 60_000 });
  // Where ward does not say, the services' consoles name those they serve.
  const sources = services.filter((s) => ward === false && s.of === "app" && s.standing === "open");
  const others = useQueries({
    queries: sources.map((s) => ({
      queryKey: ["apps", s.name],
      queryFn: async (): Promise<App[]> => {
        const module = await client.ensureQueryData(modules(s));
        try {
          return ((await module.apps?.()) ?? []).map(({ id, name }) => ({ appId: id, name, createTime: "", poolId: id, iconUrl: "" }));
        } catch (error) {
          // Module requests normally use their own query clients. A 401 on
          // this path must not sign deck out on an independent service's behalf.
          if (!config.services[s.name]?.client_id || (error as { status?: number })?.status !== 401) throw error;
          endService(config, s.name);
          throw new CallError(403, t("services.sessionOver"), true);
        }
      },
      staleTime: 60_000,
    })),
    combine: (all) => ({
      apps: all.flatMap((o) => o.data ?? []),
      loading: all.some((o) => o.isLoading),
      failures: all.flatMap((o, i) => o.error ? [{ name: sources[i].name, error: o.error }] : []),
    }),
  });
  // Anyone may read their names and icons at ward.
  const profiles = useAppProfiles(ward === false ? config.issuer : undefined, others.apps.map((a) => a.appId));
  const list = useMemo(
    () => ward ? (ofWard.data ?? []) : [...new Map(others.apps.map((a) => [a.appId, { ...a, name: profiles.get(a.appId)?.name || a.name, iconUrl: profiles.get(a.appId)?.icon_url ?? "" }])).values()],
    [ward, ofWard.data, others.apps, profiles],
  );
  const visible = useMemo(() => list.filter((a) => isInternal(a.appId) === (audience === "internal")), [list, isInternal, audience]);
  const registrations = useMemo(() => audience === "internal" ? visible.filter((a) => !consoleIds.has(a.appId)) : visible, [visible, audience, consoleIds]);
  const loading = ward !== false ? ofWard.isPending : others.loading || services.some((s) => s.of === "app" && s.standing === "asking");
  const failures = ward
    ? (ofWard.error ? [{ name: "ward" as const, error: ofWard.error }] : [])
    : [...others.failures, ...services.flatMap((s) => s.of === "app" && s.error ? [{ name: s.name, error: s.error }] : [])];
  const message = failures.map(({ name, error }) => t("apps.unread", { name: t(`services.${name}.name`), reason: error.message })).join(" ");
  const error = useMemo(() => message ? new Error(message) : null, [message]);
  // One that is gone, or that somebody else picked in this browser, is none.
  const app = picked && (loading || error || picked === unheard || list.some((a) => a.appId === picked)) ? picked : "";
  const known = useRef(list);
  known.current = list;
  const pick = useCallback((next: string) => {
    if (next && !known.current.some((a) => a.appId === next)) {
      setUnheard(next);
      void client.invalidateQueries({ queryKey: ["apps"] });
    }
    if (next) setAudience(isInternal(next) ? "internal" : "external");
    setPicked(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Without storage the pick lasts as long as the page.
    }
  }, [client, isInternal]);
  const [asked, setAsked] = useState<string | null>(null);
  const onDetail = !!useMatch({ from: "/apps/$app", shouldThrow: false });
  const navigate = useNavigate();
  const switchTo = useCallback((next: string) => {
    pick(next);
    if (onDetail) void (next ? navigate({ to: "/apps/$app", params: { app: next } }) : navigate({ to: "/apps" }));
  }, [navigate, onDetail, pick]);
  const choose = useCallback((next: string) => (next !== app && unsaved() ? setAsked(next) : switchTo(next)), [app, switchTo]);
  const value = useMemo(() => ({ list, visible, registrations, audience, setAudience, isInternal, loading, error, app, current: list.find((a) => a.appId === app), pick, choose }), [list, visible, registrations, audience, isInternal, loading, error, app, pick, choose]);
  return (
    <AppsContext value={value}>
      {children}
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => !open && setAsked(null)}
        title={t("apps.unsaved")}
        description={t("apps.unsavedHint")}
        confirmLabel={t("apps.leave")}
        done={null}
        onConfirm={async () => switchTo(asked!)}
      />
    </AppsContext>
  );
}

export function useApps(): Apps {
  const apps = useContext(AppsContext);
  if (!apps) throw new Error("useApps must be used within an AppsProvider");
  return apps;
}
