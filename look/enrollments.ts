import type { IncomingMessage, ServerResponse } from "node:http";

const studio = "01a2a202-8d5b-7f81-9894-74224bdb64fe";
const harbor = "01a2a202-8d60-7a76-a67e-cdc8c056fd12";

// The preview operator can provision two prepared business apps. Keep the
// enabled IDs per fixture, never a backend key or caller-provided settings.
export function enrollmentFixture(initial: string[]) {
  const sets = new Map<string, Set<string>>();
  const apps = (fixture: string) => {
    let active = sets.get(fixture);
    if (!active) {
      active = new Set(initial);
      sets.set(fixture, active);
    }
    return active;
  };
  async function handle(req: IncomingMessage, res: ServerResponse, url: URL, fixture: string, writer: boolean) {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    const active = apps(fixture);
    const read = req.method === "GET";
    if (!read && req.method !== "POST") return send(405, {});
    let target = url.searchParams.get("app_id");
    if ((read && (url.searchParams.size !== 1 || !target)) || (!read && url.search)) return send(400, {});
    if (!read) {
      if (!writer) return send(403, {});
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 8192) return send(413, {});
      }
      try {
        const data = JSON.parse(raw);
        if (!data || Object.keys(data).length !== 1 || typeof data.app_id !== "string" || (target && target !== data.app_id))
          return send(400, {});
        target = data.app_id;
      } catch {
        return send(400, {});
      }
    }
    if (!target) return send(400, {});
    const enabled = active.has(target),
      prepared = [studio, harbor].includes(target);
    if (!prepared && !enabled) return send(403, {});
    if (read) return send(200, { enabled, can_enroll: writer && (prepared || enabled) });
    active.add(target);
    send(200, { enabled: true, ...(!enabled && { backend_key: "look_only_" + crypto.randomUUID() }) });
  }
  return { apps, handle };
}
