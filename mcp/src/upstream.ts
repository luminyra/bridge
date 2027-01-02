import { readFileSync } from "node:fs";
import { getCACertificates } from "node:tls";

import { type CallToolResult, Client, type FetchLike, ProtocolError, ProtocolErrorCode, SdkError, SdkErrorCode, SdkHttpError, StreamableHTTPClientTransport, type Tool } from "@modelcontextprotocol/client";
import { Agent, fetch as undici } from "undici";

import { type Name, places } from "../../src/places.ts";
import type { Upstream } from "./config.ts";

// Caller is whose request goes on to a service, and how it came.
export interface Caller {
  token: string;
  client: string;
  forwardedFor: string;
  language?: string;
}

export interface Limits {
  // How long a service has to say what it offers, and to answer a call. The
  // latter is a little more than any tool takes, 5 minutes in weir, so that
  // the service itself says what became of a call that took too long.
  listMs: number;
  callMs: number;
}

// Failure is a request to a service without an answer of MCP's. refused is
// set when the service, or a proxy before it, declined to take the request.
export class Failure extends Error {
  readonly reason: string;
  readonly refused: boolean;
  // outage is set for what is wrong with the service, whoever asks.
  readonly outage: boolean;
  constructor(reason: string, { refused = false, outage = !refused, cause }: { refused?: boolean; outage?: boolean; cause?: unknown } = {}) {
    super(reason, { cause });
    this.reason = reason;
    this.refused = refused;
    this.outage = outage;
  }
}

const connectMs = 5_000;
const maxAnswer = 16 * 1024 * 1024;
const maxReason = 2_000;

// Every service is served by dock, which speaks this revision: one request for
// each call, without a handshake, and closing the connection cancels it.
const discover = { supportedVersions: ["2026-07-28"], capabilities: { tools: {} } };

// Upstreams talks to the services in Deck's configuration and nobody else: it
// follows no redirect, as the operator's token goes along.
export class Upstreams {
  readonly #ca?: string[];
  readonly #limits: Limits;
  readonly #version: string;
  readonly #agents = new Map<string, Agent>();

  constructor({ caFile, limits, version }: { caFile?: string; limits: Limits; version: string }) {
    // Trusted beside the public authorities, as in services.envsh.
    if (caFile) this.#ca = [...getCACertificates("default"), readFileSync(caFile, "utf8")];
    this.#limits = limits;
    this.#version = version;
  }

  // fetch is for ward's keys, with the same certificate authorities.
  readonly fetch = (url: string | URL, init: object, tlsName?: string): Promise<Response> => {
    let agent = this.#agents.get(tlsName ?? "");
    if (!agent) {
      agent = new Agent({ allowH2: false, maxResponseSize: maxAnswer, headersTimeout: 0, bodyTimeout: 0, connect: { ca: this.#ca, servername: tlsName, timeout: connectMs } });
      this.#agents.set(tlsName ?? "", agent);
    }
    return undici(url, { ...init, dispatcher: agent }) as unknown as Promise<Response>;
  };

  async close() {
    await Promise.all([...this.#agents.values()].map((agent) => agent.destroy()));
  }

  list(upstream: Upstream, caller: Caller): Promise<Tool[]> {
    return this.#with(upstream, caller, async (client) => (await client.listTools(undefined, { cacheMode: "bypass", timeout: this.#limits.listMs, maxTotalTimeout: this.#limits.listMs })).tools);
  }

  // call sends the request once. Whatever becomes of it, it is not sent again.
  call(upstream: Upstream, caller: Caller, tool: Tool, args: Record<string, unknown>, signal: AbortSignal): Promise<CallToolResult> {
    // Given the tool, the client neither asks for it nor repeats the call. Its
    // answer is the service's affair, and passes on as it is.
    const toolDefinition = { ...tool, outputSchema: undefined };
    return this.#with(upstream, caller, (client) => client.callTool({ name: tool.name, arguments: args }, { toolDefinition, signal, timeout: this.#limits.callMs }));
  }

  // refusal asks as Deck does whether the operator may use the service, and
  // returns why not.
  async refusal(upstream: Upstream, service: Name, caller: Caller): Promise<string | undefined> {
    try {
      const response = await this.fetch(upstream.base + places[service].who, { headers: headersFor(caller), redirect: "manual", signal: AbortSignal.timeout(this.#limits.listMs) }, upstream.tlsName);
      const text = await response.text();
      return response.ok ? undefined : ofStatus(response.status, text).reason;
    } catch (error) {
      return failureOf(error).reason;
    }
  }

  async #with<T>(upstream: Upstream, caller: Caller, use: (client: Client) => Promise<T>): Promise<T> {
    const client = new Client({ name: "deck-mcp", version: this.#version });
    try {
      const transport = new StreamableHTTPClientTransport(new URL(upstream.base + "/console/mcp"), {
        fetch: ((url, init) => this.fetch(url, init ?? {}, upstream.tlsName)) as FetchLike,
        requestInit: { headers: headersFor(caller), redirect: "error" },
      });
      await client.connect(transport, { prior: { kind: "modern", discover } });
      return await use(client);
    } catch (error) {
      if (error instanceof ProtocolError) throw error;
      throw failureOf(error);
    } finally {
      // Closes the connection of a request that is still under way.
      await client.close().catch(() => {});
    }
  }
}

function headersFor(caller: Caller): Record<string, string> {
  return {
    Authorization: "Bearer " + caller.token,
    "User-Agent": `deck-mcp (${caller.client})`,
    "X-Forwarded-For": caller.forwardedFor,
    ...(caller.language && { "Accept-Language": caller.language }),
  };
}

function failureOf(error: unknown): Failure {
  if (error instanceof Failure) return error;
  if (error instanceof SdkHttpError) return ofStatus(error.status, typeof error.data.text === "string" ? error.data.text : "");
  if (error instanceof SdkError) return new Failure(error.code === SdkErrorCode.RequestTimeout ? "it did not answer in time" : "it gave an answer that is not MCP", { cause: error });
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return new Failure("it did not answer in time", { cause: error });
  // The code tells enough. The message may name an internal address.
  for (let at: unknown = error; at instanceof Error; at = at.cause) {
    if ("code" in at && typeof at.code === "string") return new Failure(`the connection to it failed (${at.code})`, { cause: error });
  }
  return new Failure(error instanceof TypeError ? "the connection to it failed" : "it gave an answer that is not MCP", { cause: error });
}

function ofStatus(status: number, body: string): Failure {
  const said = message(body);
  const why = status === 401 ? "it does not accept this sign-in"
    : status === 403 ? "this account may not use it"
    : status === 404 ? "it does not know this address, so it may be an older version"
    : "it answered with an error";
  // 408 is a request that began, and above 499 anything may have happened.
  const refused = status >= 400 && status < 500 && status !== 408;
  return new Failure(`${why} (${status})${said && ": " + said}`, { refused, outage: status !== 401 && status !== 403 });
}

// message finds what a service says in its error, in the shapes that there
// are. A page of some proxy says nothing useful.
function message(body: string): string {
  try {
    const { error, message, detail } = JSON.parse(body) as { error?: unknown; message?: unknown; detail?: unknown };
    const inner = error && typeof error === "object" ? error as { message?: unknown; code?: unknown } : { message: error };
    const text = [inner.code, inner.message ?? message ?? detail].filter((part) => typeof part === "string").join(": ");
    return text.slice(0, maxReason);
  } catch {
    return /^\s*</.test(body) ? "" : body.trim().slice(0, maxReason);
  }
}

// notTaken tells whether a protocol error says that the call never ran.
export function notTaken(error: ProtocolError): boolean {
  return [ProtocolErrorCode.ParseError, ProtocolErrorCode.InvalidRequest, ProtocolErrorCode.MethodNotFound, ProtocolErrorCode.InvalidParams, ProtocolErrorCode.UnsupportedProtocolVersion, ProtocolErrorCode.MissingRequiredClientCapability].includes(error.code);
}
