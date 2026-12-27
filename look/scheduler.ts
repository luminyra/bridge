import type { Connect } from "vite";

import type { Crew, Tide } from "../src/features/operations/scheduler/model.ts";

// The command and its Tide process share an ID. A lost worker leaves the
// outcome unknown because Fleet does not replay remote agent launches.
export function scheduler(): Connect.NextHandleFunction {
  const start = Date.now();
  const ago = (seconds: number) => new Date(start - seconds * 1000).toISOString();
  const review = "019b203e-1847-74d7-819b-90ca97b1f941";
  const lost = "019b2038-cfc0-7fd4-9673-27f085ad18e7";
  const kind = "crew:fleet.agent";
  const transitions: Tide["transitions"] = [
    { id: review, kind, event: "ack", from: "delivered", to: "running", trigger: "signal", version: 3, time: ago(78) },
    { id: review, kind, event: "deliver", from: "queued", to: "delivered", trigger: "signal", version: 2, time: ago(79) },
    { id: review, kind, event: "", from: "", to: "queued", trigger: "signal", version: 1, time: ago(80) },
    { id: lost, kind, event: "lose", from: "running", to: "unknown", trigger: "lease-expiry", version: 6, time: ago(585) },
  ];
  return (req, res) => {
    const empty = req.url?.startsWith("/look-empty/");
    const route = req.url?.replace(/^\/look-empty/, "");
    if (req.method !== "GET" || (route !== "/api/crew" && route !== "/api/tide")) return void res.writeHead(404).end();
    const crew: Crew = {
      enabled: true,
      executors: empty ? [] : [
        { id: "worker-east", generation: 7, online: true, draining: false, seen: new Date(Date.now() - 2000).toISOString() },
        { id: "worker-west", generation: 3, online: false, draining: false, seen: ago(600) },
      ],
      commands: empty ? [] : [
        { id: lost, executor: "worker-west", state: "unknown", delivery: 1, attempts: 1, updated: ago(585) },
        { id: review, executor: "worker-east", state: "running", delivery: 1, attempts: 1, updated: ago(78) },
      ],
      more: false,
    };
    const tide: Tide = { enabled: true, leaseSeconds: 15, sweepSeconds: 2, transitions: empty ? [] : transitions };
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(route === "/api/crew" ? crew : tide));
  };
}
