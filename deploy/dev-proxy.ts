import { readFileSync } from "node:fs";
import type { ProxyOptions } from "vite";
import { names } from "../src/places.ts";
import type { OperatorConfig } from "./operator-config.js";

// The development proxy reads the operator file, or the legacy environment.
// Share the nginx method/path allowlist. Reject traversal before proxy rewriting.
const routes = readFileSync(new URL("./berth.routes", import.meta.url), "utf8").trim().split(/\r?\n/);
const berth = new RegExp(`^(?:${routes.join("|")})$`);
const guard: ProxyOptions["bypass"] = (req) => {
  const path = req.url?.split("?")[0] ?? "";
  if (path.includes("..") || !berth.test(`${req.method}:${path}`)) return false;
};
function operationGuard(rule: RegExp): NonNullable<ProxyOptions["bypass"]> {
  return (req) => { if (!rule.test(req.method + ":" + req.url)) return false; };
}
const parleyRoute = readFileSync(new URL("./parley.routes", import.meta.url), "utf8").trim();
const parleyGuard = operationGuard(new RegExp("^(" + parleyRoute + ")$"));
const pierRoute = readFileSync(new URL("./pier.routes", import.meta.url), "utf8").trim();
const pier: ProxyOptions = {
  bypass: operationGuard(new RegExp("^(" + pierRoute + ")$")),
  configure(proxy) {
    proxy.on("proxyReq", (outgoing) => {
      outgoing.removeHeader("cookie");
      outgoing.removeHeader("origin");
    });
  },
};
const beaconGuard: ProxyOptions["bypass"] = (req) => {
  if (!/^\/api\/beacon\/v1\/admin\/[a-z]+$/.test(req.url?.split("?")[0] ?? "")) return false;
};
export function proxyFor(cfg?: OperatorConfig): Record<string, ProxyOptions> {
  const proxy: Record<string, ProxyOptions> = {};
  for (const name of names) {
    const target = cfg ? cfg.services[name]?.upstream : process.env[name.toUpperCase() + "_SERVER"];
    if (!target) continue;
    const prefix = "/api/" + name;
    proxy[prefix] = {
      target, changeOrigin: true, rewrite: (path) => path.slice(prefix.length),
      ...(name === "berth" && { bypass: guard }),
      ...(name === "parley" && { bypass: parleyGuard }),
      ...(name === "beacon" && { bypass: beaconGuard }),
      ...(name === "pier" && pier),
    };
  }
  return proxy;
}
