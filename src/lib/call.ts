import { SessionOver } from "@luminyra/console/lib/ward";

import type { Name } from "../places";
import type { Config } from "./config";
import { providerOf, sessionOf } from "./sessions";
import { i18n } from "./text";

// CallError is a request to a service that failed: its HTTP status, 0 when
// there was no answer. over says that ward no longer renews the session, and
// is the only 401: that status signs the operator out, of every service that
// shares the session. One that refuses a token which ward has just renewed
// speaks for itself alone, and has the status 0 too.
export class CallError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly over = false,
  ) {
    super(message);
  }
}

// call reads something of a service that deck asks for itself, without the
// service's console: who the operator is there, and ward's apps and users. A
// token that is refused is renewed once, as it may have been revoked.
export async function call<T>(config: Config, name: Name, path: string, query: Record<string, string> = {}): Promise<T> {
  const session = sessionOf(config, name);
  const url = new URL(path.replace(/^\//, ""), config.services[name]!.server);
  for (const [k, v] of Object.entries(query)) if (v) url.searchParams.set(k, v);
  const send = async () => {
    const headers: Record<string, string> = { Authorization: `Bearer ${await session.bearer()}`, "Accept-Language": i18n.language?.startsWith("zh") ? "zh-CN" : "en" };
    // ward holds a browser to the allowed origins of the app it names.
    if (name === "ward") headers["X-Ward-App"] = providerOf(config, name).client_id;
    return fetch(url, { headers, credentials: "omit" }).catch(() => {
      throw new CallError(0, i18n.t("services.unreachable"));
    });
  };
  try {
    let res = await send();
    if (res.status === 401) {
      await session.renewed();
      res = await send();
    }
    if (!res.ok) throw new CallError(res.status === 401 ? 0 : res.status, i18n.t(res.status === 401 ? "services.refusesToken" : res.status === 403 ? "services.forbidden" : "services.answered", { status: res.status }));
    return (await res.json()) as T;
  } catch (e) {
    throw e instanceof SessionOver ? new CallError(401, i18n.t("services.sessionOver"), true) : e;
  }
}
