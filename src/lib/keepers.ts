import type { Name } from "../places";
import { call, CallError } from "./call";
import type { Config } from "./config";

// The services that keep settings of ward's apps, and serve an app only once it
// was set up there. deck reads which apps those are, and sets others up.

// Standing is how an app stands with a service that has it: in use, turned
// off, or with settings that the service cannot use.
export type Standing = "on" | "off" | "broken";

interface Keeper {
  apps: string;
  // may reads from the answer to places.who whether the operator sets apps up.
  may: "admin" | "settings";
  create: (id: string, locale: string) => object;
  key: (id: string) => { method: "POST" | "PUT"; path: string };
  settings: (id: string) => { to: string; search?: { app: string } };
}

const enc = encodeURIComponent;

const admin = (settings: Keeper["settings"], may: Keeper["may"] = "settings"): Keeper => ({
  apps: "/v1/admin/apps",
  may,
  create: (appId) => ({ appId }),
  key: (id) => ({ method: "POST", path: `/v1/admin/apps/${enc(id)}:setWardKey` }),
  settings,
});

export const keepers = {
  bell: { ...admin((id) => ({ to: `/bell/apps/${enc(id)}/settings` }), "admin"), create: (appId, defaultLocale) => ({ appId, defaultLocale }) },
  till: { apps: "/v1/apps", may: "settings", create: (id) => ({ id }), key: (id) => ({ method: "PUT", path: `/v1/apps/${enc(id)}/ward-key` }), settings: (app) => ({ to: "/till/settings", search: { app } }) },
  mast: admin((id) => ({ to: `/mast/${enc(id)}/prod/settings` })),
  crate: admin((app) => ({ to: "/crate/settings", search: { app } })),
  murmur: admin((id) => ({ to: `/murmur/apps/${enc(id)}/settings` })),
  lark: admin((id) => ({ to: `/lark/apps/${enc(id)}/settings` })),
} satisfies Partial<Record<Name, Keeper>>;

export type KeeperName = keyof typeof keepers;

export const isKeeper = (name: Name): name is KeeperName => name in keepers;

export const maySetUp = (name: KeeperName, who: unknown) => (who as Record<string, unknown> | undefined)?.[keepers[name].may] === true;

interface Row {
  appId?: string;
  id?: string;
  enabled?: boolean;
  problem?: string;
  stopped?: boolean;
}

// standings are the apps that a service has, by their IDs, and how they stand.
export function standings(answer: { apps?: Row[] }): Record<string, Standing> {
  return Object.fromEntries((answer.apps ?? []).map((a) => [a.appId ?? a.id ?? "", a.problem || a.stopped ? "broken" : a.enabled ? "on" : "off"]));
}

// kept reads them. The end of a session of the service's own is a failure of it
// alone, as it says nothing of deck's.
export const kept = (config: Config, name: KeeperName) =>
  call<{ apps?: Row[] }>(config, name, keepers[name].apps)
    .then(standings)
    .catch((e: unknown) => {
      if (e instanceof CallError && e.over && config.services[name]?.client_id) throw new CallError(0, e.message);
      throw e;
    });

// serve sets an app up at a service. When that fails the service may have it all
// the same: somebody else did it, or the answer was lost.
export async function serve(config: Config, name: KeeperName, app: string, locale: string): Promise<void> {
  try {
    await call(config, name, keepers[name].apps, {}, { method: "POST", body: keepers[name].create(app, locale) });
  } catch (e) {
    if (!(app in (await kept(config, name).catch(() => ({}))))) throw e;
  }
}

// giveKey stores the app's key at ward with a service, which checks it there.
export function giveKey(config: Config, name: KeeperName, app: string, key: string): Promise<unknown> {
  const { method, path } = keepers[name].key(app);
  return call(config, name, path, {}, { method, body: { key } });
}
