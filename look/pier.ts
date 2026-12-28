import type { Connect } from "vite";

// Read-only status for a single illustrative node. No client/session IDs or
// infrastructure credentials appear in the real response or the fixture.
export function pier(): Connect.NextHandleFunction {
  const names = ["chat", "presence", "receipts", "typing", "contacts", "rooms", "files", "mentions", "reactions", "sync", "push", "delivery audit"];
  return (req, res, next) => {
    const match = /^(?:\/look-(\w+))?\/v1\/admin\/status$/.exec(new URL(req.url ?? "/", "http://localhost").pathname);
    if (!match) return next();
    const state = match[1], empty = state === "empty";
    const json = (code: number, value: unknown) => res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(value));
    if (req.headers.authorization !== "Bearer look") return json(401, { error: "authentication required" });
    if (state === "denied") return json(403, { error: "Pier operator role required" });
    if (req.method !== "GET") return res.writeHead(405, { Allow: "GET" }).end();
    if (state === "error") return json(503, { error: "Pier status unavailable" });
    if (state === "slow") return;
    return json(200, { live: true, ready: state !== "degraded", nats_connected: state !== "degraded", node: "pier-east-01", version: "0.5.0-look", identity_signing: true,
      connections: empty ? 0 : 208, pending: empty ? 0 : 3, admission: empty ? {total: 0, waiting: 0, sources: 0, users: 0} : { total: 211, waiting: 3, sources: 86, users: 163 },
      services: empty ? [] : names.map((name, i) => String(i + 1) + " " + name + " gateway." + name.replaceAll(" ", ".")) });
  };
}
