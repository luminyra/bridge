import type { Connect } from "vite";

export function tug(): Connect.NextHandleFunction {
  const observedAt = new Date().toISOString();
  const services = [
    { name: "atoll", pid: 0, address: "http://127.0.0.1:18089", after: ["ward"] },
    { name: "bell", pid: 3151, address: "http://127.0.0.1:18081", after: ["ward"] },
    { name: "quay", pid: 3152, address: "http://127.0.0.1:18000", after: ["ward"] },
    { name: "ward", pid: 3149, address: "http://localhost:18080" },
  ];
  return (req, res, next) => {
    const match = /^(?:\/look-(\w+))?\/api\/tug$/.exec(req.url ?? "");
    if (!match) return next();
    if (req.method !== "GET") return res.writeHead(405).end();
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ observedAt, services: match[1] === "empty" ? [] : services }));
  };
}
