import { reviewLease } from "./fleet.ts";
import { randomUUID } from "node:crypto";
import type { Connect } from "vite";

import type { Lease, Preview, Template } from "../src/features/operations/sandbox/model";

const templates: Template[] = [
  { name: "python", version: 7, cpu: 2, memory_mib: 2048, default_ttl_seconds: 1800, max_ttl_seconds: 14400, public: false, domains: ["pypi.org", "files.pythonhosted.org"], previews: true },
  { name: "go", version: 3, cpu: 4, memory_mib: 4096, default_ttl_seconds: 3600, max_ttl_seconds: 21600, public: false, domains: [], previews: false },
];

const at = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
function create(t: Template, ttl = t.default_ttl_seconds, age = 0): Lease {
  return {
    id: randomUUID(), template: t.name, version: t.version, cpu: t.cpu, memory_mib: t.memory_mib, state: "running",
    created_at: at(-age), expires_at: at(ttl - age), max_expires_at: at(t.max_ttl_seconds - age),
  };
}

// One in-memory tenant serves the Atoll and Isle pages. Only running leases
// have a work container and therefore a stats endpoint.
export function sandbox(): Connect.NextHandleFunction {
  const leases = [create(templates[0], 3600, 120), { ...create(templates[1], 7200, 480), id: reviewLease }, create(templates[0], 1800, 3600)];
  const previews = new Map<string, Preview[]>();
  const orders = new Map<string, { lease: Lease; ttl: number }>();
  return async (req, res) => {
    const json = (data: unknown, status = 200) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    if (req.headers.authorization !== "Bearer look") return json({ detail: "Unauthorized" }, 401);
    if (req.url === "/look-empty/v1/templates") return json({ templates: [] });
    if (req.url === "/look-empty/v1/leases") return json({ leases: [] });
    for (const l of leases) {
      if (l.state === "running" && Date.parse(l.expires_at) <= Date.now()) {
        l.state = "ended";
        l.end_reason = "expired";
        l.ended_at = l.expires_at;
      }
    }
    if (req.method === "GET" && req.url === "/v1/templates") return json({ templates });
    if (req.method === "GET" && req.url === "/v1/leases?active=true") {
      return json({ leases: leases.filter((l) => l.state !== "ended").slice(0, 100), active_only: true });
    }
    if (req.method === "GET" && req.url === "/v1/leases") return json({ leases: leases.slice(0, 100) });
    const [, id, action, preview] = /^\/v1\/leases\/([a-f0-9-]+)(?:\/(stats|extend|previews(?:\/([a-f0-9-]+))?))?$/.exec(req.url ?? "") ?? [];
    const l = leases.find((lease) => lease.id === id);
    if (id && !l) return json({ detail: "Forbidden" }, 403);
    if (l && !action && req.method === "DELETE") {
      if (l.state !== "ended") {
        l.state = "ended";
        l.ended_at = at(0);
        l.end_reason = "stopped";
      }
      return res.writeHead(204).end();
    }
    if (l && l.state !== "running") return json({ detail: "Lease ended" }, 409);
    if (l && action === "stats" && req.method === "GET") {
      const tick = Math.floor(Date.now() / 10_000) % 12;
      return json({
        at: at(0), cpu: l.cpu * (18.6 + tick), cpuLimit: l.cpu, memory: (l.memory_mib / 4 + tick) * 1024 ** 2,
        memoryLimit: l.memory_mib * 1024 ** 2, pids: l.cpu * 5, readBytes: 34603008, writeBytes: 7340032,
      });
    }
    const links = (l && previews.get(l.id)) ?? [];
    if (l && action === "previews" && req.method === "GET") return json({ previews: links, mode: "integrated" });
    if (l && preview && req.method === "DELETE") {
      previews.set(l.id, links.filter((link) => link.id !== preview));
      return res.writeHead(204).end();
    }
    if (req.method !== "POST" || (req.url !== "/v1/leases" && action !== "extend" && action !== "previews")) return json({ detail: "Not found" }, 404);
    let input: { template?: string; ttl_seconds?: number; port?: number };
    try {
      let body = "";
      for await (const chunk of req) body += chunk;
      input = JSON.parse(body);
    } catch {
      return json({ detail: "Invalid JSON" }, 400);
    }
    const ttl = input?.ttl_seconds ?? 0;
    if (!Number.isInteger(ttl) || ttl < 0) return json({ detail: "Invalid lifetime" }, 400);
    if (l && action === "previews") {
      if (!templates.find((o) => o.name === l.template)?.previews) return json({ detail: "The template allows no previews" }, 403);
      const link = { id: randomUUID(), port: input.port ?? 0, created_at: at(0), expires_at: at(ttl) };
      previews.set(l.id, [...links, link]);
      return json({ ...link, url: `https://${link.id}.preview.example.com/`, mode: "integrated" });
    }
    if (l) {
      const expiry = at(ttl);
      if (!ttl || expiry > l.max_expires_at) return json({ detail: "Invalid expiry" }, 400);
      if (expiry > l.expires_at) l.expires_at = expiry;
      return json(l);
    }
    const key = req.headers["idempotency-key"];
    if (typeof key !== "string" || !key) return json({ detail: "Missing Idempotency-Key" }, 400);
    const previous = orders.get(key);
    if (previous) return previous.lease.template === input?.template && previous.ttl === ttl ? json(previous.lease) : json({ detail: "Request changed" }, 409);
    const t = templates.find((o) => o.name === input?.template);
    if (!t || ttl > t.max_ttl_seconds) return json({ detail: "Invalid order" }, 400);
    const lease = create(t, ttl || t.default_ttl_seconds);
    leases.unshift(lease);
    orders.set(key, { lease, ttl });
    return json(lease);
  };
}
