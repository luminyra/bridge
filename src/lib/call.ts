import { SessionOver } from "@luminyra/console/lib/ward";

import type { Name } from "../places";
import type { Config } from "./config";
import { endService, main, providerOf, sessionOf } from "./sessions";
import { i18n } from "./text";

// CallError is a request to a service that failed: its HTTP status, 0 when
// there was no answer. over says that ward no longer renews the session, and
// only ends deck's sign-in (401) for a shared session. One that refuses a
// token which ward has just renewed has status 0 too. lost says that no answer
// came, so that a change may have been made all the same.
export class CallError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly over = false,
    readonly lost = false,
  ) {
    super(message);
  }
}

// said is what a service gives as the reason of a refusal.
async function said(res: Response): Promise<string> {
  const v = (await res.json().catch(() => null)) as { detail?: unknown; message?: unknown } | null;
  return String(v?.detail || v?.message || "").slice(0, 300);
}

// Chromium can keep an unread no-store response in flight until the request
// times out. Release its body when only the status matters.
function discard(res: Response) {
  void res.body?.cancel().catch(() => undefined);
}

// call reads something of a service that deck asks for itself, without the
// service's console: who the operator is there, and ward's apps and users. A
// token that is refused is renewed once, as it may have been revoked. change
// sends something instead, as for setting an app up.
export async function call<T>(config: Config, name: Name, path: string, query: Record<string, string> = {}, change?: { method: "POST" | "PUT"; body: unknown }): Promise<T> {
  const session = sessionOf(config, name);
  const url = new URL(path.replace(/^\//, ""), config.services[name]!.server);
  for (const [k, v] of Object.entries(query)) if (v) url.searchParams.set(k, v);
  const send = async () => {
    const headers: Record<string, string> = { Authorization: `Bearer ${await session.bearer()}`, "Accept-Language": i18n.language?.startsWith("zh") ? "zh-CN" : "en" };
    // ward holds a browser to the allowed origins of the app it names.
    if (name === "ward") headers["X-Ward-App"] = providerOf(config, name).client_id;
    if (change) headers["Content-Type"] = "application/json";
    return fetch(url, { headers, credentials: "omit", redirect: "error", ...(change ? { method: change.method, body: JSON.stringify(change.body) } : { signal: AbortSignal.timeout(15_000) }) }).catch(() => {
      throw new CallError(0, i18n.t("services.unreachable"), false, true);
    });
  };
  try {
    let res = await send();
    if (res.status === 401) {
      discard(res);
      await session.renewed();
      res = await send();
    }
    if (!res.ok && change && res.status !== 401 && res.status !== 403) throw new CallError(res.status, (await said(res)) || i18n.t("services.answered", { status: res.status }));
    if (!res.ok) {
      discard(res);
      throw new CallError(res.status === 401 ? 0 : res.status, i18n.t(res.status === 401 ? "services.refusesToken" : res.status === 403 ? "services.forbidden" : "services.answered", { status: res.status }));
    }
    return (await res.json()) as T;
  } catch (e) {
    if (!(e instanceof SessionOver)) throw e;
    if (session !== main) endService(config, name);
    throw new CallError(session === main ? 401 : 403, i18n.t("services.sessionOver"), true);
  }
}
