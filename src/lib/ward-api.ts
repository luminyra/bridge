import { closeRegistration } from "@luminyra/console/lib/registration";
import { call, CallError } from "./call";
import type { Config } from "./config";
import type { Ask } from "./people";

// What deck asks of ward for itself: the apps there are, and their users; and
// what it has ward do for a new app.

export interface App {
  admission?: "open" | "invite_only" | "closed";
  appId: string;
  name: string;
  createTime: string;
  // poolId is the same in the apps that share their users.
  poolId: string;
  // iconUrl is of the app's icon, or empty without one.
  iconUrl: string;
}

export interface User {
  userId: string;
  displayName: string;
  username: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  disabled: boolean;
  createTime: string;
}

const enc = encodeURIComponent;

export const apps = (config: Config, first?: Promise<{ apps?: App[] }>) =>
  (first ?? call<{ apps?: App[] }>(config, "ward", "/v1/apps")).then((r) => [...(r.apps ?? [])].sort((a, b) => a.createTime.localeCompare(b.createTime) || a.appId.localeCompare(b.appId)));

export const user = (config: Config, app: string, id: string) => call<User>(config, "ward", `/v1/apps/${enc(app)}/users/${enc(id)}`);

// find looks a user of an app up by their whole email address, username or
// phone number, which is how ward finds them, compared ignoring case.
export const find = (config: Config, app: string, identifier: string) => call<{ users?: User[] }>(config, "ward", `/v1/apps/${enc(app)}/users`, { identifier }).then((r) => r.users ?? []);

// asking finds users for lib/people. An ID that ward does not know is nobody.
export const asking = (config: Config): Ask => ({
  byID: (app, id) =>
    user(config, app, id).catch((e: unknown) => {
      if (e instanceof CallError && (e.status === 404 || e.status === 400)) return null;
      throw e;
    }),
  bySignIn: (app, identifier) => find(config, app, identifier),
});

// createApp makes an app, with users of its own or those of another.
export const createApp = (config: Config, name: string, shareUsersWith: string, closeSignUp: boolean) =>
  call<App & { signUp?: string[] }>(config, "ward", "/v1/apps", {}, { method: "POST", body: { name, shareUsersWith, closeSignUp } });

export const setAppIcon = (config: Config, app: string, image: string) => call<App>(config, "ward", `/v1/apps/${enc(app)}:setIcon`, {}, { method: "POST", body: { image: image.split(",")[1] } });

export const closeSignUp = (config: Config, app: App, shared: boolean) => call(config, "ward", `/v1/apps/${enc(app.appId)}:setSignUp`, {}, { method: "POST", body: closeRegistration(app, shared) });

// makeReadKey makes a key of the app that only reads. ward shows it this once.
export const makeReadKey = (config: Config, app: string) => call<{ secret: string }>(config, "ward", `/v1/apps/${enc(app)}/secretKeys`, {}, { method: "POST", body: { readOnly: true } }).then((r) => r.secret);
