import { enrollmentFixture } from "./enrollments.ts";
import type { Connect } from "vite";
import type { Kind, Rules, SettingsChange, State } from "../modules/beacon/src/api.ts";

// Look mirrors the list contract so search, page boundaries and filtered exports
// can be tried locally. The first sample is the original bookstore campaign.
function catalog(state: State, q: URLSearchParams) {
  const kind = q.get("kind") as Kind;
  const limit = Number(q.get("limit") ?? 20);
  if (!Object.hasOwn(state, kind) || !Number.isInteger(limit) || limit < 1 || limit > 100) return;
  const needle = (q.get("q") ?? "").trim().toLowerCase();
  const channel = q.get("channel"), campaign = q.get("campaign"), placement = q.get("placement");
  const placements = new Map(state.placements.map((p) => [p.id, p]));
  const campaigns = new Map(state.campaigns.map((c) => [c.id, c]));
  const now = Date.now();
  const live = (link: State["links"][number]) => {
    const c = campaigns.get(link.campaign);
    return link.status === "active" && (!link.expires_at || Date.parse(link.expires_at) > now) && c?.status === "active"
      && (!c.starts_at || Date.parse(c.starts_at) <= now) && (!c.ends_at || Date.parse(c.ends_at) > now);
  };
  const named = (r: { id: string; name: string }, code = "") =>
    (!q.get("id") || r.id === q.get("id")) && [r.id, r.name, code].some((v) => v.toLowerCase().includes(needle));
  const links = kind === "links" ? state.links.filter((r) => named(r, r.code) && (!campaign || r.campaign === campaign)
    && (!placement || r.placement === placement) && (!channel || placements.get(r.placement)?.channel === channel)) : [];
  const filtered = kind === "links" ? (q.get("active") === "true" ? links.filter(live) : links)
    : kind === "placements" ? state.placements.filter((r) => named(r) && (!channel || r.channel === channel))
    : kind === "campaigns" ? state.campaigns.filter((r) => named(r) && (q.get("eligible") !== "true" || r.status !== "revoked"))
    : state.channels.filter((r) => named(r));
  const signature = JSON.stringify([kind, q.get("app_id"), q.get("env"), needle, channel, campaign, placement, q.get("id"), q.get("eligible"), q.get("active")]);
  let start = 0;
  if (q.get("cursor")) {
    try {
      const [scope, id] = JSON.parse(Buffer.from(q.get("cursor")!, "base64url").toString());
      start = filtered.findIndex((r) => r.id === id) + 1;
      if (!start || scope !== signature) return;
    } catch { return; }
  }
  const items = filtered.slice(start, start + limit);
  const last = items.at(-1);
  const ids = new Set(items.map((r) => r.id));
  const pageLinks = links.filter((r) => ids.has(r.id));
  const placementIDs = new Set(pageLinks.map((r) => r.placement));
  const parents = state.placements.filter((p) => placementIDs.has(p.id));
  const channelIDs = new Set((kind === "placements" ? state.placements.filter((p) => ids.has(p.id)) : parents).map((p) => p.channel));
  const campaignIDs = new Set(pageLinks.map((r) => r.campaign));
  return { items, ...(last && start + items.length < filtered.length && { next_cursor: Buffer.from(JSON.stringify([signature, last.id])).toString("base64url") }),
    related: { placements: parents, channels: state.channels.filter((c) => channelIDs.has(c.id)), campaigns: state.campaigns.filter((c) => campaignIDs.has(c.id)) },
    ...(kind === "links" && { active_count: links.filter(live).length }) };
}

// Each preview app has its own disposable campaigns. No link resolves.
export function beacon(): Connect.NextHandleFunction {
  const apps = ["01a2a202-8d43-7a49-bd6d-8588e016ad4d", "01a2a202-8d51-76f5-a2d8-edf9261bb394"];
  const destinations = ["https://example.org/", "https://example.org/start"];
  const initial: State = {
    campaigns: [{ id: "launch", name: "Open day", status: "active", goal: "Discover", starts_at: "", ends_at: "", destination: destinations[0] }],
    channels: [{ id: "print", name: "Print" }],
    placements: [{ id: "stand", channel: "print", name: "Main entrance" }],
    links: [
      {
        id: "preview",
        code: "preview",
        url: "https://go.example.org/r/preview",
        name: "Poster",
        campaign: "launch",
        placement: "stand",
        expires_at: "",
        shareable: true,
        status: "active",
      },
    ],
  };
  for (let n = 1; n <= 105; n++) {
    const suffix = String(n).padStart(3, "0");
    const campaign = "campaign-" + suffix, channel = "channel-" + suffix, placement = "placement-" + suffix, id = "book-" + suffix;
    initial.campaigns.push({ ...initial.campaigns[0], id: campaign, name: "书展活动 " + suffix });
    initial.channels.push({ id: channel, name: "合作渠道 " + suffix });
    initial.placements.push({ id: placement, channel, name: "展台 " + suffix });
    initial.links.push({ ...initial.links[0], id, code: id, campaign, placement, name: "书展海报 " + suffix, url: "https://go.example.org/r/" + id,
      ...(n === 104 && { status: "paused" }) });
  }
  const enrollment = enrollmentFixture("beacon", apps);
  const states = new Map<string, State>([[apps[0], initial]]);
  const usual: Rules = { destinations, attribution: "last", window_days: 30, events: ["landing", "download"], conversions: ["custom_outcome"] };
  // What was saved for each app, newest first.
  const saves = new Map<string, SettingsChange[]>();
  return async (req, res) => {
    const json = (value: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(value));
    };
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.headers.authorization !== "Bearer look") return json({}, 401);
    if (url.pathname.startsWith("/look-denied/")) return json({}, 403);
    if (url.pathname.startsWith("/look-error/")) return json({}, 503);
    if (url.pathname.startsWith("/look-slow/")) return;
    const action = url.pathname.split("/").at(-1)!;
    const fixture = url.pathname.split("/")[1].startsWith("look-") ? url.pathname.split("/")[1] : "";
    const writer = fixture !== "look-viewer";
    if (action === "enrollments") return enrollment.handle(req,res,url,fixture,writer);
    const activeApps = [...enrollment.apps(fixture)];
    const app = url.searchParams.get("app_id") ?? apps[0];
    if (!activeApps.includes(app)) return json({}, 403);
    if (action === "operator")
      return json({
        id: "look",
        apps:activeApps, can_enroll:writer,
        destinations,
        events: ["redirect", "landing", "ward.user.created", "download", "login", "custom_outcome"],
        attribution: "last",
        env: "prod",
      });
    if (!url.searchParams.get("app_id") || url.searchParams.get("env") !== "prod") return json({}, 403);
    const key = url.pathname.startsWith("/look-empty/") ? "empty-" + app : app;
    if (!states.has(key)) states.set(key, { campaigns: [], channels: [], placements: [], links: [] });
    const state = states.get(key)!;
    const saved = saves.get(key) ?? [];
    const settings = () => ({ ...(saved[0]?.after ?? usual), revision: String(saved[0]?.revision ?? 0), saved: saved.length > 0, editable: writer,
      ...(saved[0] && { updated_by: saved[0].actor, updated_at: saved[0].changed_at }) });
    if (req.method === "GET") {
      if (action === "settings") return json(settings());
      if (action === "changes") return json({ items: saved });
      if (action === "state") return json(state);
      if (action === "summary") return json({ campaigns: state.campaigns.length, channels: state.channels.length, placements: state.placements.length,
        links: state.links.length, eligible_campaigns: state.campaigns.filter((c) => c.status !== "revoked").length });
      if (action === "catalog") { const page = catalog(state, url.searchParams); return page ? json(page) : json({ error: "Invalid catalog request" }, 400); }
      return json({}, 404);
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    if (action === "settings") {
      const { revision, ...after }: Rules & { revision: string } = body;
      if (!writer) return json({}, 403);
      if (revision !== settings().revision) return json({}, 409);
      const before = saved[0]?.after ?? usual;
      const gone = before.destinations.filter((d) => !after.destinations.includes(d));
      const campaigns = state.campaigns.filter((c) => c.status === "active" && gone.includes(c.destination));
      if (campaigns.length) return json({ error: "destination in use by an active campaign", campaigns: campaigns.slice(0, 20) }, 409);
      saves.set(key, [{ revision: Number(revision) + 1, actor: "look", changed_at: new Date().toISOString(), before, after }, ...saved]);
      return json({ ...after, revision: String(Number(revision) + 1), saved: true, editable: true });
    }
    if (action === "funnel") {
      return json({
        steps: body.steps.map((name: string, index: number) => ({
          name,
          count: Math.floor(3000 / (index + 1)),
          unique: Math.floor(1200 / (index + 1)),
          reached: Math.floor(1200 / (index + 1) ** 2),
        })),
      });
    }
    if (!Object.hasOwn(state, action)) return json({}, 404);
    const rows = state[action as Kind];
    const id = body.id || crypto.randomUUID();
    const item = { ...body, id, ...(action === "links" ? { code: id, url: "https://go.example.org/r/" + id } : {}) };
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) rows.push(item);
    else rows[index] = item;
    return json(item);
  };
}
