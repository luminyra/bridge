import { readdirSync, readFileSync } from "node:fs";
import type { ProxyOptions } from "vite";
import { type Name, names, places } from "../src/places.ts";
import type { OperatorConfig } from "./operator-config.js";

// The development proxy reads the operator file, or the legacy environment.
// It passes on what the image's nginx does (services.envsh): of a service with
// a <service>.routes file only the operations in it, of any other what is under
// its console's API, and never a path that climbs.
const routes = new Map(readdirSync(import.meta.dirname).filter((file) => file.endsWith(".routes")).map((file) => {
  const lines = readFileSync(new URL(file, import.meta.url), "utf8").trimEnd().split("\n");
  return [file.slice(0, -".routes".length), new RegExp(`^(${lines.join("|")})$`)];
}));
export const guarded = [...routes.keys()].sort();

// passes tells whether a request goes on, by its method and its address as it
// was sent, such as /api/till/v1/me?x=1.
export function passes(name: Name, method = "", url = ""): boolean {
  if (/^[^?]*(\.|%2e)(\.|%2e)/i.test(url) || !url.startsWith(`/api/${name}${places[name].under}`)) return false;
  return routes.get(name)?.test(`${method}:${url}`) ?? true;
}

export function proxyFor(cfg?: OperatorConfig): Record<string, ProxyOptions> {
  const proxy: Record<string, ProxyOptions> = {};
  for (const name of names) {
    const target = cfg ? cfg.services[name]?.upstream : process.env[name.toUpperCase() + "_SERVER"];
    if (!target) continue;
    const prefix = "/api/" + name;
    proxy[prefix] = {
      target, changeOrigin: true, rewrite: (path) => path.slice(prefix.length),
      bypass: (req) => passes(name, req.method, req.url) ? undefined : false,
      // As in proxy.conf.
      configure(proxy) {
        proxy.on("proxyReq", (outgoing) => {
          outgoing.removeHeader("cookie");
          outgoing.removeHeader("origin");
        });
      },
    };
  }
  return proxy;
}
