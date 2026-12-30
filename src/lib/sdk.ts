import type { Connection } from "@luminyra/console/embed";
import { i18n } from "./text.ts";

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

function serviceUrl(value: string): URL {
  const url = new URL(value, globalThis.location?.href);
  if (url.username || url.password || url.hash ||
    !(url.protocol === "https:" || (url.protocol === "http:" && localHosts.has(url.hostname)))) {
    throw new TypeError("Invalid service URL");
  }
  return url;
}

function servicePath(base: URL): string {
  return base.pathname.endsWith("/") ? base.pathname : base.pathname + "/";
}

function serviceTarget(base: URL, input: RequestInfo | URL): URL {
  const target = serviceUrl(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const basePath = servicePath(base);
  if (target.origin !== base.origin || !target.pathname.startsWith(basePath)) {
    throw new TypeError("Invalid service target");
  }
  return target;
}

function requestHeaders(input: RequestInfo | URL, init?: RequestInit): Headers {
  return new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
}

async function userToken(source: string | (() => string | Promise<string>)): Promise<string> {
  const token = typeof source === "function" ? await source() : source;
  if (!token || typeof token !== "string" || /\s|^(?:(?:[a-z][a-z0-9-]*_)?(?:sk|rk|mk|mo|enroll)_|-----BEGIN)/i.test(token)) {
    throw new TypeError("Expected a user access token");
  }
  return token;
}

// Management APIs that handle their own renewal and error envelopes use the
// same origin, language and redirect policy as the generated clients.
export async function platformFetch(
  server: string,
  url: RequestInfo | URL,
  init: RequestInit,
  language: string,
  wardSession = false,
): Promise<Response> {
  const target = serviceTarget(serviceUrl(server), url);
  const headers = requestHeaders(url, init);
  headers.set("Accept-Language", language.startsWith("zh") ? "zh-CN" : language || "en");
  const credentials = init.credentials ?? (url instanceof Request ? url.credentials : undefined);
  const session = wardSession && !headers.has("Authorization") && credentials === "include" && headers.has("X-Ward-App");
  return fetch(url instanceof Request ? url : target, {
    ...init,
    headers,
    credentials: session ? "include" : "omit",
    redirect: "error",
    cache: "no-store",
  });
}

/** Adapt a Deck session to the HTTP options expected by platform SDKs. */
export function sdkHttpOptions(
  connection: Pick<Connection, "server" | "bearer" | "expired">,
  { wardSession = false, language = () => i18n.language || "en" }: { wardSession?: boolean; language?: () => string } = {},
) {
  const base = serviceUrl(connection.server);
  return {
    baseUrl: base.href,
    accessToken: () => userToken(connection.bearer),
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await platformFetch(base.href, input, init ?? {}, language(), wardSession);
      if (response.status === 401 && requestHeaders(input, init).has("Authorization")) connection.expired();
      return response;
    },
  } satisfies {
    baseUrl: string;
    accessToken: string | (() => string | Promise<string>);
    fetch: typeof fetch;
  };
}

/** Use the same authenticated transport for Deck-owned management endpoints. */
export async function sdkFetch(
  connection: Pick<Connection, "server" | "bearer" | "expired">,
  input: RequestInfo | URL,
  init: RequestInit = {},
) {
  const headers = requestHeaders(input, init);
  headers.set("Authorization", "Bearer " + await userToken(connection.bearer));
  return sdkHttpOptions(connection).fetch(input, { ...init, headers });
}

export type SdkHttpOptions = ReturnType<typeof sdkHttpOptions>;
export type SdkClientConstructor<T> = new (options: SdkHttpOptions) => T;

/** Construct any generated platform client with the same Deck session policy. */
export function sdkClient<T>(Client: SdkClientConstructor<T>, connection: Pick<Connection, "server" | "bearer" | "expired">): T {
  return new Client(sdkHttpOptions(connection));
}
