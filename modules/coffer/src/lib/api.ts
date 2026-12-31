import { CofferClient, HttpError, type CofferWhoAmI as Me } from "@luminyra/coffer";
import { shareLook } from "@luminyra/console/lib/look";
import { serverURL } from "@luminyra/console/lib/server";
import { SessionOver, type WardProvider } from "@luminyra/console/lib/ward";

import { sdkHttpOptions } from "../../../../src/lib/sdk.ts";
import { refusalOf } from "./refusal";
import { i18n } from "./text";
import { actThrough, bearer, type Host } from "./ward";

// ApiError is a refusal of coffer's: its HTTP status, its code, when it
// has one, and what the console says of it; detail is what coffer says, in
// English, where that is safe to show.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly detail = "",
  ) {
    super(message);
  }
}

// ConsoleConfig is config.json, beside index.html: the ward to sign in at,
// the console's app there, and where coffer's API is. A server is
// resolved against the console's own address, so "/" is its own origin, as
// behind one reverse proxy.
export interface ConsoleConfig extends WardProvider {
  server: string;
}

let settings: ConsoleConfig = { issuer: "", client_id: "", server: "" };

// settled is the configuration in force.
export const settled = () => settings;

// connect takes the place of config.json and of signing in at ward, in a page
// that this console is embedded in.
export function connect(to: Host) {
  settings = { ...to.ward, server: to.server };
  actThrough(to);
}

export async function config(): Promise<ConsoleConfig> {
  const res = await fetch(new URL("config.json", document.baseURI), { cache: "no-store" });
  // A host that answers every path with index.html, as single-page hosts
  // and the dev server do, has no config.json either.
  const json = res.headers.get("content-type")?.includes("json") ?? false;
  if (!res.ok && res.status !== 404) throw new ApiError(res.status, "", res.statusText);
  const cfg: Partial<ConsoleConfig & { look_domain: string }> = res.ok && json ? await res.json() : {};
  shareLook(cfg.look_domain);
  if (!cfg.issuer || !cfg.client_id || !cfg.server) throw new Error(i18n.t("login.unconfigured"));
  settings = { issuer: cfg.issuer, client_id: cfg.client_id, server: serverURL(cfg.server, window.location.href).href };
  return settings;
}

// onForbidden is told when coffer refuses a call with 403, as whoever is
// signed in may have stopped being a manager; App and embed.tsx set it.
let forbidden = () => {};
export const onForbidden = (tell: () => void) => {
  forbidden = tell;
};

// The query client already handles expired sessions. The initial me probe
// converts a refusal to a sign-in prompt without notifying the host twice.
async function request<T>(operation: (client: CofferClient) => Promise<T>): Promise<T> {
  try {
    const options = sdkHttpOptions({ server: settings.server, bearer, expired: () => {} }, { language: () => i18n.language || "en" });
    return await operation(new CofferClient(options));
  } catch (error) {
    if (error instanceof SessionOver) throw new ApiError(401, "", i18n.t("login.expired"));
    if (error instanceof TypeError) throw new Error(i18n.t("errors.unreachable"), { cause: error });
    if (!(error instanceof HttpError)) throw error;
    if (error.code === "INVALID_JSON" && error.status < 400) throw new ApiError(502, error.code, i18n.t("errors.502"));
    const key = `errors.${error.status}`;
    const said = i18n.exists(key) ? i18n.t(key as "errors.403") : i18n.t("errors.other", { status: error.status });
    // Only RFC 9457 validation details are safe to show, and they are in English.
    const validation = error.status === 400 || error.status === 409 || error.status === 422;
    const detail = validation && isRecord(error.details) && typeof error.details.detail === "string" ? error.details.detail : "";
    const refusal = refusalOf(detail);
    throw new ApiError(error.status, error.code, refusal ? i18n.t(`refusals.${refusal.key}`, { value: refusal.value }) : i18n.language.startsWith("en") && detail ? detail : said, detail);
  }
}

export async function api<T>(operation: (client: CofferClient) => Promise<T>): Promise<T> {
  try {
    return await request(operation);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) forbidden();
    throw error;
  }
}

// me is who signed in, and whether they manage the organization's
// credentials. coffer answers everybody it knows, so that a refusal means
// that ward no longer vouches for the session.
export async function me(): Promise<Me> {
  try {
    return await request((c) => c.me());
  } catch (e) {
    throw e instanceof ApiError && e.status === 403 ? new ApiError(401, e.code, i18n.t("login.refused")) : e;
  }
}

// Parameters and action schemas are arbitrary JSON in the SDK. Only objects
// contain the named values that a reviewer can inspect.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type {
  CofferAction as Action,
  CofferApproval as Approval,
  CofferCredential as Credential,
  CofferCredentialVersion as CredentialVersion,
  CofferEvent as AuditEvent,
  CofferGrant as Grant,
  CofferInvocation as Invocation,
  CofferPage as Page,
  CofferProvider as Provider,
  CofferReview as Review,
  CofferScopeValue as ScopeValue,
  CofferTestResult as TestResult,
  CofferWhoAmI as Me,
} from "@luminyra/coffer";
