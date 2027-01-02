import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

import { toNodeHandler } from "@modelcontextprotocol/node";
import { type AuthInfo, bearerAuthChallengeResponse, createMcpHandler, OAuthError, verifyBearerToken } from "@modelcontextprotocol/server";

import { verifierFor, WardUnavailable } from "./auth.ts";
import { Catalog } from "./catalog.ts";
import type { Endpoint, Settings } from "./config.ts";
import type { Log } from "./log.ts";
import { clientName, toolServer } from "./tools.ts";
import { type Caller, type Limits, Upstreams } from "./upstream.ts";

export interface Options {
  settings: Settings;
  log: Log;
  version: string;
  limits?: Limits;
}

// What a request may be at most. berth takes 6 MiB for a plugin with its
// files, and the call is wrapped around it. nginx allows as much.
const maxRequest = 7 * 1024 * 1024;

const metadataPath = "/.well-known/oauth-protected-resource";

// createDeckMCP serves the MCP endpoints, their metadata and /healthz.
export function createDeckMCP({ settings, log, version, limits = { listMs: 10_000, callMs: 330_000 } }: Options): { server: Server; close(): Promise<void> } {
  const { endpoints, issuer } = settings;
  const upstreams = new Upstreams({ caFile: settings.caFile, limits, version });
  const catalog = new Catalog(upstreams);
  const verifier = verifierFor(issuer, (url, init) => upstreams.fetch(url, init));
  // An SDK message may quote a request, so the log has only its kind.
  const report = (error: unknown) => log("request failed", { error: error instanceof Error ? error.name : "unknown" });

  const served = new Map(endpoints.map((endpoint) => {
    const handler = createMcpHandler(({ authInfo }) => {
      const { caller, claims } = authInfo!.extra as { caller: Caller; claims: Record<string, unknown> };
      return toolServer({ endpoint, endpoints, catalog, upstreams, log, version }, caller, claims);
    }, { onerror: report, logger: {}, maxRequestBodySize: maxRequest });
    return [endpoint.path, { endpoint, handler, node: toNodeHandler(handler, { onerror: report, maxRequestBodySize: maxRequest }), verifier: verifier(endpoint.audience) }] as const;
  }));
  const metadata = new Map<string, Endpoint>(endpoints.map((endpoint) => [new URL(endpoint.metadata).pathname, endpoint]));
  // For a client that looks no further than the host.
  metadata.set(metadataPath, endpoints[0]);

  async function handle(req: IncomingMessage & { auth?: AuthInfo }, res: ServerResponse) {
    const path = (req.url ?? "/").split("?")[0];
    if (path === "/healthz") return answer(res, new Response("ok\n"));

    const described = metadata.get(path);
    if (described) return answer(res, describe(req.method, described, issuer));

    const serving = served.get(path);
    if (!serving) return answer(res, new Response("Not found\n", { status: 404 }));
    const { endpoint, node, verifier } = serving;
    // Clients other than pages send no Origin, and no page of another site has
    // any business here.
    if (req.headers.origin && req.headers.origin !== new URL(endpoint.url).origin) return answer(res, Response.json({ error: "forbidden", error_description: "This origin is not allowed" }, { status: 403 }));
    let auth: AuthInfo;
    try {
      auth = await verifyBearerToken(req.headers.authorization, { verifier });
    } catch (error) {
      if (error instanceof OAuthError) return answer(res, bearerAuthChallengeResponse(error, { resourceMetadataUrl: endpoint.metadata }));
      if (!(error instanceof WardUnavailable)) throw error;
      log("ward unavailable");
      return answer(res, Response.json({ error: "temporarily_unavailable", error_description: error.message }, { status: 503, headers: { "Retry-After": "10" } }));
    }
    req.auth = { ...auth, extra: { ...auth.extra, caller: callerOf(req, auth.token) } };
    await node(req, res);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      report(error);
      if (res.headersSent) res.destroy();
      else res.writeHead(500).end();
    });
  });
  return {
    server,
    async close() {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      await Promise.all([...served.values()].map(({ handler }) => handler.close()));
      server.closeAllConnections();
      await closed;
      await upstreams.close();
    },
  };
}

// describe is the metadata of RFC 9728: who signs in to this resource.
function describe(method: string | undefined, endpoint: Endpoint, issuer: string): Response {
  const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" };
  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET" } });
  if (method !== "GET" && method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD, OPTIONS" } });
  return Response.json({
    resource: endpoint.url,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
    resource_name: endpoint.path === "/mcp" ? "Deck" : `Deck: ${endpoint.services[0]}`,
  }, { headers });
}

// callerOf reads what goes on to the services. As any proxy does, it adds the
// address that the request came from to the chain.
function callerOf(req: IncomingMessage, token: string): Caller {
  const chain = [req.headers["x-forwarded-for"] ?? [], req.socket.remoteAddress?.replace(/^::ffff:/, "") ?? []].flat();
  return { token, client: clientName(req.headers["user-agent"]) ?? "unknown", forwardedFor: chain.join(", "), language: req.headers["accept-language"] };
}

async function answer(res: ServerResponse, response: Response) {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(new Uint8Array(await response.arrayBuffer()));
}
