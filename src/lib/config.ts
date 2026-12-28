import { validAppIDs } from "../../deploy/operator-config.js";
import { type Name, names, places } from "../places.ts";

// Where a service is, and the app of ward's that its operators sign in to,
// where that is not deck's or the service has a session of its own there.
export interface ServiceConfig {
  server: string;
  client_id?: string;
  public_url?: string;
}

// Config is config.json, beside index.html: the ward to sign in at, deck's
// app there, and the services there are.
export interface Config {
  issuer: string;
  client_id: string;
  internal_app_ids?: string[];
  services: Partial<Record<Name, ServiceConfig>>;
}

// readConfig checks what config.json says. A server is resolved against
// deck's own address, so "/api/till/" is on its origin. Services deck does
// not know, as a newer one might, are left out.
export function readConfig(json: unknown, base: string): Config | null {
  const cfg = (json ?? {}) as Partial<Config>;
  if (!cfg.issuer || !cfg.client_id || typeof cfg.services !== "object" || !cfg.services) return null;
  if (cfg.internal_app_ids !== undefined && !validAppIDs(cfg.internal_app_ids)) return null;
  const services: Config["services"] = {};
  for (const name of names) {
    const s = cfg.services[name];
    if (!s?.server) continue;
    const app = s.client_id || cfg.client_id;
    const publicURL = name === "weir" && gatewayURL(s.public_url);
    services[name] = {
      server: baseURL(s.server, base),
      ...(app !== cfg.client_id || "apart" in places[name] ? { client_id: app } : {}),
      ...(publicURL && { public_url: publicURL }),
    };
  }
  return Object.keys(services).length ? { issuer: cfg.issuer, client_id: cfg.client_id, ...(cfg.internal_app_ids && { internal_app_ids: cfg.internal_app_ids }), services } : null;
}

// Weir's public address appears in shell commands beside a newly issued key.
// Accept a plain HTTPS base, with an optional path prefix.
function gatewayURL(value: unknown) {
  if (typeof value !== "string" || !/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9/_.~-]*)?$/.test(value) || !URL.canParse(value)) return;
  return baseURL(value, value);
}

// baseURL is a server as a base that the paths of its API extend.
function baseURL(server: string, base: string): string {
  const u = new URL(server, base);
  if (!u.pathname.endsWith("/")) u.pathname += "/";
  return u.href;
}
