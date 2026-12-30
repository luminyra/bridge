import type { Connection } from "@luminyra/console/embed";
import { i18n } from "./text";
import { sdkFetch } from "./sdk";

export type Change = { method: "POST" | "DELETE"; body?: unknown; idempotencyKey?: string };
export type Api = <T>(path: string, change?: Change) => Promise<T>;

export class ServiceResponseError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function serviceClient(connection: Connection): Api {
  return async <T,>(path: string, change?: Change) => {
    if (path.startsWith("//") || path.includes("\\")) throw new Error("Invalid service path");
    const base = new URL(connection.server);
    const url = new URL(path.replace(/^\/+/, ""), base);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new Error("Invalid service path");
    const headers = new Headers();
    if (change?.idempotencyKey) headers.set("Idempotency-Key", change.idempotencyKey);
    if (change?.body) headers.set("Content-Type", "application/json");
    const res = await sdkFetch(connection, url, {
      headers, method: change?.method, body: JSON.stringify(change?.body),
      signal: change ? undefined : AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const problem = await res.json().catch(() => null);
      const message = problem?.detail || problem?.title || problem?.error || i18n.t("services.answered", { status: res.status });
      throw new ServiceResponseError(res.status, String(message).slice(0, 300));
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  };
}
