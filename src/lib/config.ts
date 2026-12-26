import { type Name, names, places } from "../places.ts";

// Where a service is, and the app of ward's that its operators sign in to,
// where that is not bridge's or the service has a session of its own there.
export interface ServiceConfig {
  server: string;
  client_id?: string;
}

// Config is config.json, beside index.html: the ward to sign in at, bridge's
// app there, and the services there are.
export interface Config {
  issuer: string;
  client_id: string;
  services: Partial<Record<Name, ServiceConfig>>;
}

// readConfig checks what config.json says. A server is resolved against
// bridge's own address, so "/api/till/" is on its origin. Services bridge does
// not know, as a newer one might, are left out.
export function readConfig(json: unknown, base: string): Config | null {
  const cfg = (json ?? {}) as Partial<Config>;
  if (!cfg.issuer || !cfg.client_id || typeof cfg.services !== "object" || !cfg.services) return null;
  const services: Config["services"] = {};
  for (const name of names) {
    const s = cfg.services[name];
    if (!s?.server) continue;
    const app = s.client_id || cfg.client_id;
    services[name] = { server: baseURL(s.server, base), ...(app !== cfg.client_id || "apart" in places[name] ? { client_id: app } : {}) };
  }
  return Object.keys(services).length ? { issuer: cfg.issuer, client_id: cfg.client_id, services } : null;
}

// baseURL is a server as a base that the paths of its API extend.
function baseURL(server: string, base: string): string {
  const u = new URL(server, base);
  if (!u.pathname.endsWith("/")) u.pathname += "/";
  return u.href;
}
