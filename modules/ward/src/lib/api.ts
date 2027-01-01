import type { Connection } from "@luminyra/console/embed";
import { shareLook } from "@luminyra/console/lib/look";
import { serverURL } from "@luminyra/console/lib/server";
import type { WardProvider } from "@luminyra/console/lib/ward";
import { HttpError, type WardClient } from "@luminyra/ward";

import { platformFetch } from "../../../../src/lib/sdk.ts";
import { createWardClient } from "../../../../src/lib/platform-clients.ts";
import { failureOf, saidBy } from "./failure.ts";
import { i18n } from "./text.ts";
import { SessionOver, ward } from "./ward.ts";

export class ApiError extends Error {
  readonly status: number;
  // raw is what was answered, where message says it in the console's words.
  readonly raw?: string;

  constructor(status: number, message: string, raw?: string) {
    super(message);
    this.status = status;
    this.raw = raw;
  }
}

// ConsoleConfig is config.json, beside index.html: the ward to sign in at,
// the app whose users with an operator's role may administer it, and where
// ward's API is, which is the issuer unless said otherwise. A server is
// resolved against the console's own address, so "/" is its own origin, as
// behind one reverse proxy.
export interface ConsoleConfig extends WardProvider {
  server: string;
}

let settings: ConsoleConfig = { issuer: "", client_id: "", server: "" };
let bearer = ward.bearer;

// settled is the configuration in force.
export const settled = () => settings;

// connect takes the place of config.json and of signing in at ward, in a page
// that this console is embedded in.
export function connect(to: Connection) {
  settings = { ...to.ward, server: to.server };
  bearer = to.bearer;
}

export async function config(): Promise<ConsoleConfig> {
  const res = await fetch(new URL("config.json", document.baseURI), { cache: "no-store" });
  // A host that answers every path with index.html, as single-page hosts
  // and the dev server do, has no config.json either.
  const json = res.headers.get("content-type")?.includes("json") ?? false;
  if (!res.ok && res.status !== 404) throw new ApiError(res.status, res.statusText);
  const cfg: Partial<ConsoleConfig & { look_domain: string }> = res.ok && json ? await res.json() : {};
  shareLook(cfg.look_domain);
  if (!cfg.issuer || !cfg.client_id) throw new Error(i18n.t("login.unconfigured"));
  settings = { issuer: cfg.issuer, client_id: cfg.client_id, server: serverURL(cfg.server || cfg.issuer, window.location.href).href };
  return settings;
}

type Query = Record<string, string | number | undefined>;

const language = () => i18n.language?.startsWith("zh") ? "zh-CN" : "en";

// request calls ward's API as the signed-in user. ward holds a browser to
// the allowed origins of the app in X-Ward-App, the console's; app is the
// one to act for, in X-Ward-For-App, in the calls an app's backend makes.
async function request<T>(method: string, path: string, { body, query, app }: { body?: unknown; query?: Query; app?: string } = {}): Promise<T> {
  let token: string;
  try {
    token = await bearer();
  } catch (e) {
    throw e instanceof SessionOver ? new ApiError(401, e.message) : e;
  }
  const url = new URL(path.replace(/^\//, ""), settings.server);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "X-Ward-App": settings.client_id };
  if (app) headers["X-Ward-For-App"] = app;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await platformFetch(settings.server, url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, language()).catch((e: unknown) => {
    throw failure(0, e instanceof Error ? e.message : String(e));
  });
  const text = await res.text();
  if (!res.ok) throw failure(res.status, text, res.statusText);
  return (text ? JSON.parse(text) : undefined) as T;
}

// failure is in ward's words, which are in the user's language, or else in
// the console's, with what was answered kept beside it.
function failure(status: number, text: string, fallback = ""): ApiError {
  const said = status > 0 ? saidBy(text) : undefined;
  return said ? new ApiError(status, said) : new ApiError(status, i18n.t(`errors.${failureOf(status)}`), [status || "", text.trim().slice(0, 500) || fallback].filter(Boolean).join(" "));
}

// api calls ward; api with an app acts for that app.
export const api = {
  get: <T>(path: string, query?: Query, app?: string) => request<T>("GET", path, { query, app }),
  post: <T>(path: string, body: unknown = {}, app?: string) => request<T>("POST", path, { body, app }),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, { body }),
  del: (path: string) => request<unknown>("DELETE", path),
};

export const enc = encodeURIComponent;

// appPath is a path of an app's own API.
export const appPath = (app: string, rest = "") => `/v1/apps/${enc(app)}${rest}`;

// The Ward SDK covers the signed-in account. The query client handles 401
// once, except during the initial sign-in probe, just as for the admin API.
async function self<T>(call: (client: WardClient) => Promise<T>): Promise<T> {
  const client = createWardClient({ server: settings.server, bearer, expired: () => {} }, settings.client_id, language);
  try {
    return await call(client);
  } catch (e) {
    if (e instanceof SessionOver) throw new ApiError(401, e.message);
    if (e instanceof HttpError) {
      if (e.code === "INVALID_JSON" && e.status < 400) throw failure(502, "");
      throw failure(e.status, JSON.stringify(e.details) ?? "", e.message);
    }
    if (e instanceof TypeError) throw failure(0, e.message);
    throw e;
  }
}

// Proto JSON can omit fields with default values.
export async function me(): Promise<User> {
  const user = await self((client) => client.getProfile());
  if (!user?.userId) throw failure(502, "");
  return { email: "", emailVerified: false, displayName: "", createTime: "", disabled: false, username: "", phone: "", phoneVerified: false, ...user, userId: user.userId };
}

export const account = {
  changePassword: (currentPassword: string, newPassword: string) => self((client) => client.changePassword({ currentPassword, newPassword })),
  async factors() {
    const result = await self((client) => client.getFactors());
    if (!result) throw failure(502, "");
    return result;
  },
  disableTotp: (password: string) => self((client) => client.disableTotp({ password })),
  async enrollTotp(password: string) {
    const result = await self((client) => client.enrollTotp({ password }));
    if (!result?.secret || !result.uri) throw failure(502, "");
    return { secret: result.secret, uri: result.uri };
  },
  async confirmTotp(code: string) {
    const result = await self((client) => client.confirmTotp({ code }));
    if (!result?.codes?.length) throw failure(502, "");
    return result.codes;
  },
  async events(): Promise<Event[]> {
    const result = await self((client) => client.listEvents({ pageSize: 20 }));
    return (result?.events ?? []).map((event) => ({ type: "", time: "", ipAddress: "", userAgent: "", ...event }));
  },
  async sessions(): Promise<OpenSession[]> {
    const result = await self((client) => client.listSessions());
    return (result?.sessions ?? []).map(({ device, ...session }) => {
      if (!session.sessionId) throw failure(502, "");
      return {
        createTime: "", expireTime: "", current: false, lastUsedTime: "", ipAddress: "", userAgent: "", appId: "", singleSignOn: false,
        ...session, sessionId: session.sessionId, device: device && { platform: "", name: "", ...device },
      };
    });
  },
  revokeSession: (sessionId: string) => self((client) => client.revokeSession({ sessionId })),
  revokeAllSessions: () => self((client) => client.revokeAllSessions()),
};

// --- shapes of ward's API, as api/proto defines them ---

export interface App {
  appId: string;
  name: string;
  // iconUrl is of the app's icon, or empty without one.
  iconUrl: string;
  pictureUrl?: string;
  allowedOrigins: string[];
  createTime: string;
  verifyEmailUrl: string;
  resetPasswordUrl: string;
  changeEmailUrl: string;
  loginPolicy?: LoginPolicy;
  // A ward that cannot set one of these leaves it out. Times are durations such
  // as "3600s", and without customized the values are those of ward's own
  // configuration.
  usernamePolicy?: { changeInterval: string; hold: string; reserved: string[]; givenPrefix?: string };
  passwordPolicy?: { minLength: number; breachCheck?: boolean; breachCheckAvailable?: boolean };
  sessionPolicy?: { idle: string; lifetime: string; customized: boolean };
  codePolicy?: { lifetime: string; maxAttempts: number };
  deviceLoginLifetime?: string;
  accountRates?: AccountRates;
  textRate?: { perApp: Rate; customized: boolean };
  poolId: string;
  signUp: string[];
  admission?: "open" | "invite_only" | "closed";
  signIn: string[];
  // deviceLogin lets users sign in by approving it on another device; ward
  // before v0.36.0 does not have it.
  deviceLogin?: boolean;
  passkeyRpId: string;
  passkeyOrigins: string[];
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  identityProviders: IdentityProvider[];
}

// AppEvent is something an operator did to an app; userId is empty for the
// holder of the admin token.
export interface AppEvent {
  type: string;
  time: string;
  userId: string;
  // keyHint is how the secret key ends that it is about, if it is about one.
  keyHint?: string;
}

// Rate is how many calls ward lets through in a window.
export interface Rate {
  max: number;
  window: string;
}

export interface AccountRates {
  loginPerSource: Rate;
  loginPerAccount: Rate;
  mailPerSource: Rate;
  mailPerAccount: Rate;
  loginCustomized: boolean;
  mailCustomized: boolean;
}

export interface LoginPolicy {
  platformRules: { platform: string; conflict: string }[];
  maxSessions: number;
}

export interface IdentityProvider {
  id: string;
  name: string;
  issuer: string;
  clientId: string;
  kind: string;
  // takePicture has new users start with the picture that the provider tells.
  takePicture?: boolean;
  wechat?: { openAppId: string; mpAppId: string; mpScope: string; signUp: boolean };
}

export interface SecretKey {
  keyId: string;
  hint: string;
  createTime: string;
  revokeTime?: string;
  // readOnly is a key that only reads, which begins with rk_.
  readOnly?: boolean;
}

export interface Webhook {
  webhookId: string;
  url: string;
  eventTypes: string[];
  description: string;
  createTime: string;
  updateTime: string;
  previousSecretExpireTime?: string;
  enabled: boolean;
}

export interface MailTemplate {
  name: string;
  subject: string;
  text: string;
  custom: boolean;
}

export interface User {
  userId: string;
  picture?: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  createTime: string;
  disabled: boolean;
  username: string;
  phone: string;
  phoneVerified: boolean;
  // Why a disabled user is, and when ward enables them by itself.
  disableReason?: string;
  disableEndTime?: string;
}

// ReportCase is a user with the reports of them that are open together, or
// were settled together, which the last four are of.
export interface ReportCase {
  caseId: string;
  user: User;
  reportCount: string;
  kinds: { kind: string; count: string }[];
  createTime: string;
  lastReportTime: string;
  settleTime?: string;
  upheld: boolean;
  reason: string;
  operatorId: string;
}

// UserReport is what one user said of another.
export interface UserReport {
  reportId: string;
  reporter: User;
  kind: string;
  note: string;
  createTime: string;
}

export interface Identity {
  identityId: string;
  provider: string;
  issuer: string;
  subject: string;
  email: string;
  createTime: string;
}

export interface Event {
  type: string;
  time: string;
  ipAddress: string;
  userAgent: string;
}

export interface Organization {
  organizationId: string;
  name: string;
  createTime: string;
}

export interface Member {
  userId: string;
  roles: string[];
  joinTime: string;
}

export interface Access {
  roles: string[];
  organizations: { organization: Organization; roles: string[] }[];
}

export interface Machine {
  machineId: string;
  kind: string;
  displayName: string;
  ownerUserId: string;
  organizationId: string;
  roles: string[];
  organizationRoles: string[];
  scopes: string[];
  disabled: boolean;
  keys: MachineKey[];
  createTime: string;
  updateTime: string;
}

export interface MachineKey {
  keyId: string;
  algorithm: string;
  name: string;
  createTime: string;
  expireTime?: string;
  lastUseTime?: string;
}

export interface OpenSession {
  sessionId: string;
  createTime: string;
  expireTime: string;
  current: boolean;
  lastUsedTime: string;
  ipAddress: string;
  userAgent: string;
  device?: { platform: string; name: string };
  appId: string;
  singleSignOn: boolean;
}

// nameOf is what to call a user: their name, or what they sign in with.
export function nameOf(u: Pick<User, "displayName" | "username" | "email" | "phone" | "userId">): string {
  return u.displayName || u.username || u.email || u.phone || u.userId.slice(0, 8);
}
