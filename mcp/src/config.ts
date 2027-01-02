import { readFileSync } from "node:fs";

import { getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/server";

import operatorConfig, { type OperatorConfig } from "../../deploy/operator-config.js";
import { type Name, names } from "../../src/places.ts";

// Upstream is one process that answers for one or more of Deck's services:
// Fleet's has crew, tide and tug too, and Atoll's has isle.
export interface Upstream {
  base: string;
  tlsName?: string;
  services: Name[];
}

// Endpoint is an address that a client signs in to: /mcp for the services that
// take the tokens of Deck's app, and /mcp/<service> for each with its own app.
export interface Endpoint {
  path: string;
  // The resource as clients and ward name it, and where its metadata is.
  url: string;
  metadata: string;
  // The app at ward that tokens must be for.
  audience: string;
  services: Name[];
  upstreams: Upstream[];
  // All services of the same app, which tell whose a shared process's tool is.
  peers: Name[];
}

export interface Settings {
  issuer: string;
  caFile?: string;
  endpoints: Endpoint[];
}

// readSettings takes what Deck's nginx takes: the operator file, which is the
// only source when it is there, or else the environment.
export function readSettings(env: NodeJS.ProcessEnv): Settings {
  let text: string | undefined;
  try {
    text = readFileSync(env.DECK_CONFIG || "/etc/deck/deck.json", "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (text !== undefined) return settingsOf(operatorConfig(JSON.parse(text), names, false));
  try {
    return settingsOf(operatorConfig(fromEnvironment(env), names, false));
  } catch (error) {
    throw new Error((error as Error).message.replace(/^deck\.json/, "The environment as deck.json"), { cause: error });
  }
}

function fromEnvironment(env: NodeJS.ProcessEnv) {
  const services = names.flatMap((name) => {
    const of = (key: string) => env[`${name.toUpperCase()}_${key}`] || undefined;
    return of("SERVER") ? [[name, { upstream: of("SERVER"), tls_name: of("TLS_NAME"), client_id: of("APP") }]] : [];
  });
  return {
    issuer: env.WARD_ISSUER,
    client_id: env.DECK_APP,
    upstream_ca_file: env.UPSTREAM_CA_FILE || undefined,
    // MCP_SERVER is nginx's way here, which deck-mcp itself has no use for.
    mcp: { upstream: env.MCP_SERVER || "http://127.0.0.1", public_url: env.MCP_PUBLIC_URL },
    services: Object.fromEntries(services),
  };
}

export function settingsOf(cfg: OperatorConfig): Settings {
  if (!cfg.mcp) throw new Error("deck.json: mcp is needed, with the public_url of the MCP endpoint");
  const publicURL = cfg.mcp.public_url;
  const enabled = names.filter((name) => cfg.services[name]);
  const appOf = (name: Name) => cfg.services[name]!.client_id || cfg.client_id!;
  const endpoint = (path: string, audience: string, services: Name[]): Endpoint => {
    const url = publicURL + path.slice("/mcp".length);
    return { path, url, metadata: getOAuthProtectedResourceMetadataUrl(new URL(url)), audience, services, upstreams: upstreamsOf(cfg, services), peers: enabled.filter((name) => appOf(name) === audience) };
  };
  const apart = enabled.filter((name) => appOf(name) !== cfg.client_id);
  return {
    issuer: cfg.issuer!,
    caFile: cfg.upstream_ca_file,
    endpoints: [
      endpoint("/mcp", cfg.client_id!, enabled.filter((name) => !apart.includes(name))),
      ...apart.map((name) => endpoint("/mcp/" + name, appOf(name), [name])),
    ],
  };
}

function upstreamsOf(cfg: OperatorConfig, services: Name[]): Upstream[] {
  const found = new Map<string, Upstream>();
  for (const name of services) {
    const { upstream, tls_name: tlsName } = cfg.services[name]!;
    const base = new URL(upstream!).href.replace(/\/$/, "");
    const key = `${base} ${tlsName ?? ""}`;
    const known = found.get(key);
    if (known) known.services.push(name);
    else found.set(key, { base, tlsName, services: [name] });
  }
  return [...found.values()];
}
