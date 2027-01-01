import { enrollmentFixture } from "./enrollments.ts";
import type { Connect } from "vite";
const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const buyer = "01a2a202-8db2-72e1-b280-002527dc3780";
const started = Date.now();
const rooms = Array.from({ length: 24 }, (_, i) => {
  const created = started - (i + 1) * 3600000;
  const status = i < 3 ? "open" : i % 2 ? "ended" : "expired";
  return {
    id: "01944000-0000-7000-8000-" + String(i + 1).padStart(12, "0"),
    title: ["Editorial review", "Reader hotline", "Audio rehearsal"][i] ?? "Archive " + (i + 1),
    kind: ["video", "guest", "audio"][i % 3],
    status,
    capacity: [12, 2, 8][i % 3],
    rtcNode: ["rtc-east", "rtc-west", "default"][i % 3],
    createdAt: new Date(created).toISOString(),
    expiresAt: new Date(status === "expired" ? created + 3600000 : created + 86400000).toISOString(),
    endedAt: status === "ended" ? new Date(created + 1800000).toISOString() : null,
  };
});
export function parley(): Connect.NextHandleFunction {
  const enrollment = enrollmentFixture("parley", [shop]);
  const links = new Map<string, string>();
  const settings = { maxParticipants: 100, maxInvitations: 500, revision: 1 };
  const changes: object[] = [];
  const owner = (room: { id: string }) => "owner-" + room.id.slice(-4);
  return async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const fixture = url.pathname.split("/")[1].startsWith("look-") ? url.pathname.split("/")[1] : "";
    const path = fixture ? url.pathname.slice(fixture.length + 1) : url.pathname;
    const empty = fixture === "look-empty" || url.searchParams.get("app_id") !== shop;
    const writer = fixture !== "look-viewer";
    const json = (status: number, value: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(value));
    };
    if (req.headers.authorization !== "Bearer look") return json(401, {});
    if (fixture === "look-denied") return json(403, {});
    if (fixture === "look-error") return json(503, {});
    if (fixture === "look-slow") return;
    if (path === "/v1/admin/enrollments") return enrollment.handle(req, res, url, fixture, writer);
    const apps = enrollment.apps(fixture);
    if (req.method === "GET" && path === "/v1/admin/operator")
      return json(200, { apps: [...apps], can_enroll: writer });
    if (!apps.has(url.searchParams.get("app_id") ?? "")) return json(403, {});
    const now = new Date().toISOString();
    const data = empty ? [] : rooms;
    if (path === "/v1/admin/settings") {
      if (req.method === "GET")
        return json(200, {
          settings,
          ranges: { maxParticipants: { min: 2, max: 100 }, maxInvitations: { min: 1, max: 500 } },
          changes,
          canChange: writer,
        });
      if (req.method !== "POST") return json(405, {});
      if (!writer) return json(403, {});
      let raw = "";
      for await (const chunk of req) raw += chunk;
      let next;
      try {
        next = JSON.parse(raw);
      } catch {
        return json(400, {});
      }
      if (next?.revision !== settings.revision) return json(409, {});
      changes.unshift({
        revision: settings.revision + 1,
        changedAt: now,
        actor: buyer,
        oldMaxParticipants: settings.maxParticipants,
        newMaxParticipants: next.maxParticipants,
        oldMaxInvitations: settings.maxInvitations,
        newMaxInvitations: next.maxInvitations,
      });
      Object.assign(settings, next, { revision: settings.revision + 1 });
      return json(200, settings);
    }
    const endpoint = path.match(/^\/v1\/admin\/sessions\/([^/]+)\/(people|user-links)$/);
    if (endpoint) {
      const room = data.find((r) => r.id === endpoint[1]);
      if (!room) return json(404, {});
      const identity = owner(room),
        key = fixture + "/" + identity;
      if (endpoint[2] === "people" && req.method === "GET")
        return json(200, {
          people: [{ identity, owner: true, userId: links.get(key) ?? "" }],
          canLink: writer,
          more: false,
        });
      if (endpoint[2] !== "user-links" || !["POST", "DELETE"].includes(req.method ?? ""))
        return json(405, {});
      if (!writer) return json(403, {});
      let raw = "";
      for await (const chunk of req) raw += chunk;
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return json(400, {});
      }
      if (body?.identity !== identity || body?.userId !== buyer) return json(404, {});
      if (req.method === "DELETE") {
        if (links.get(key) !== body.userId) return json(409, {});
        links.delete(key);
      } else links.set(key, body.userId);
      return json(200, { linked: req.method === "POST" });
    }
    if (req.method !== "GET") return json(405, {});
    if (path === "/v1/admin/overview")
      return json(200, {
        maxOpen: 8,
        openSessions: data.filter((r) => r.status === "open").length,
        usage: {
          day: now.slice(0, 10),
          sessionsCreated: data.filter((r) => r.createdAt.startsWith(now.slice(0, 10))).length,
          observedConnections: empty ? 0 : 3,
          observedParticipantSeconds: empty ? 0 : 900,
        },
        sessions: data,
      });
    const q = url.searchParams;
    const user = path.match(/^\/v1\/admin\/users\/([^/]+)\/sessions$/)?.[1];
    if (user || path === "/v1/admin/sessions") {
      const needle = (q.get("q") ?? "").toLowerCase();
      const filtered = data.filter(
        (r) =>
          (!user || links.get(fixture + "/" + owner(r)) === user) &&
          (!q.has("kind") || r.kind === q.get("kind")) &&
          (!q.has("status") || r.status === q.get("status")) &&
          (r.title.toLowerCase().includes(needle) || r.id.includes(needle)),
      );
      const offset = q.has("before") ? filtered.findIndex((r) => r.id === q.get("before")) + 1 : 0;
      return json(200, {
        sessions: filtered.slice(offset, offset + 20),
        next: filtered.length > offset + 20 ? filtered[offset + 19].id : "",
      });
    }
    const room = data.find((r) => path === "/v1/admin/sessions/" + r.id + "/presence");
    if (!room) return json(404, {});
    if (room.status !== "open") return json(410, {});
    const connections =
      room.kind === "guest"
        ? [{ identity: "guest-reader", published: null }]
        : room.kind === "audio"
          ? []
          : [
              { identity: "editor", published: { microphone: true, camera: true, screen: true } },
              { identity: "reviewer", published: { microphone: false, camera: false, screen: false }, subscriptions: [
                { publisher: "editor", source: "camera", connected: true, first: { elapsedMs: 315, path: "relay" } },
                { publisher: "editor", source: "microphone", connected: false },
              ] },
            ];
    json(200, { exists: room.kind !== "audio", observedAt: now, connections });
  };
}
