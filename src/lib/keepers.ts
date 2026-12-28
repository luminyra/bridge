import type { Name } from "../places";
import { call, CallError } from "./call";
import type { Config } from "./config";
import { credentialOf } from "./credential";
import { i18n } from "./text";

// The services that keep settings of ward's apps, and serve an app only once it
// was set up there. deck reads which apps those are, and sets others up.

// Standing is how an app stands with a service that has it: in use, turned
// off, or with settings that the service cannot use.
export type Standing = "on" | "off" | "broken";

interface Keeper {
  // may reads from the answer to places.who whether the operator sets apps up.
  may: "admin" | "settings";
  settings: (id: string) => { to: string; search?: { app: string } };
}

const enc = encodeURIComponent;

const adminApps = "/v1/admin/apps";
const oldTillApps = "/v1/apps";
const keeper = (settings: Keeper["settings"], may: Keeper["may"] = "settings"): Keeper => ({ may, settings });

export const keepers = {
  bell: keeper((id) => ({ to: `/bell/apps/${enc(id)}/settings` }), "admin"),
  till: keeper((app) => ({ to: "/till/settings", search: { app } })),
  mast: keeper((id) => ({ to: `/mast/${enc(id)}/prod/settings` })),
  crate: keeper((app) => ({ to: "/crate/settings", search: { app } })),
  murmur: keeper((id) => ({ to: `/murmur/apps/${enc(id)}/settings` })),
  lark: keeper((id) => ({ to: `/lark/apps/${enc(id)}/settings` })),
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

// Only an absent collection on a read selects the older Till API. Keep that
// choice for both writes: a failed change must never be replayed on another URL.
export async function kept(config: Config, name: KeeperName) {
  try {
    try {
      return { apps: standings(await call<{ apps?: Row[] }>(config, name, adminApps)), legacyTill: false };
    } catch (e) {
      if (name !== "till" || !(e instanceof CallError) || e.status !== 404) throw e;
      return { apps: standings(await call<{ apps?: Row[] }>(config, name, oldTillApps)), legacyTill: true };
    }
  } catch (e) {
    if (e instanceof CallError && e.over && config.services[name]?.client_id) throw new CallError(0, e.message);
    throw e;
  }
}

// A conflict or uncertain result can mean the app was set up already. Read
// it back on the same route; authorization and validation errors stand.
export async function serve(config: Config, name: KeeperName, appId: string, defaultLocale: string, legacyTill: boolean): Promise<void> {
  const legacy = name === "till" && legacyTill;
  const path = legacy ? oldTillApps : adminApps;
  const body = legacy ? { id: appId } : name === "bell" ? { appId, defaultLocale } : { appId };
  try {
    await call(config, name, path, {}, { method: "POST", body });
  } catch (e) {
    if (!(e instanceof CallError)) throw e;
    // Till historically reports this conflict as an invalid app_id (400).
    const already = name === "till" && e.status === 400 && e.message === "till serves this app already.";
    if (!already && !e.lost && e.status !== 409 && e.status < 500) throw e;
    const listed = await call<{ apps?: Row[] }>(config, name, path).then(standings).catch(() => ({}));
    if (!Object.hasOwn(listed, appId)) throw e;
  }
}

export function giveKey(config: Config, name: KeeperName, app: string, key: string, legacyTill: boolean): Promise<unknown> {
  if (name === "till" && legacyTill) return call(config, name, `${oldTillApps}/${enc(app)}/ward-key`, {}, { method: "PUT", body: { key } });
  return call(config, name, `${adminApps}/${enc(app)}:setWardKey`, {}, { method: "POST", body: { key } });
}

// Till's settings still live at /v1/apps even with the common setup API.
// Keep only the status in Deck's query cache, never the settings or key hint.
export async function readCredential(config: Config, name: KeeperName, app: string) {
  const path = name === "till" ? oldTillApps : adminApps;
  const answer = await call<unknown>(config, name, `${path}/${enc(app)}`);
  const status = credentialOf(name, app, answer);
  if (status === "brokenSettings") throw new Error(i18n.t("apps.credentials.brokenSettings"));
  if (!status) throw new Error(i18n.t("apps.credentials.badResponse"));
  return status;
}
