import type { Connection } from "@luminyra/console/embed";
import { i18n } from "./text";

export type Change = { method: "POST" | "DELETE"; body?: unknown; idempotencyKey?: string };
export type Api = <T>(path: string, change?: Change) => Promise<T>;

export class ServiceResponseError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function serviceClient(connection: Connection): Api {
  return async <T,>(path: string, change?: Change) => {
    const url = new URL(path.replace(/^\//, ""), connection.server);
    if (!url.href.startsWith(connection.server)) throw new Error("Invalid service path");
    const token = await connection.bearer();
    const headers = new Headers({ Authorization: `Bearer ${token}`, "Accept-Language": i18n.language });
    if (change?.idempotencyKey) headers.set("Idempotency-Key", change.idempotencyKey);
    if (change?.body) headers.set("Content-Type", "application/json");
    const res = await fetch(url, {
      headers, method: change?.method, body: JSON.stringify(change?.body),
      credentials: "omit", redirect: "error", cache: "no-store",
      signal: change ? undefined : AbortSignal.timeout(20_000),
    });
    if (res.status === 401) connection.expired();
    if (!res.ok) {
      const problem = await res.json().catch(() => null);
      const message = problem?.detail || problem?.title || problem?.error || i18n.t("services.answered", { status: res.status });
      throw new ServiceResponseError(res.status, String(message).slice(0, 300));
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  };
}
