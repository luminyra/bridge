import { enrollmentFixture } from "./enrollments.ts";
import type { Connect } from "vite";

import type { Install, Policy } from "../modules/berth/src/api.ts";
import { berthContent } from "./berth-content.ts";
import { reviewMachine } from "./fleet.ts";

// All changes stay in this preview server. Keep credential names only.
export function berth(): Connect.NextHandleFunction {
  const userId = "operator";
  const appId = "look";
  const enrollments = enrollmentFixture("berth", [appId]);
  const now = () => new Date().toISOString();
  const plugins = [
    { id: "notebook", name: "Notebook", package: "@demo/notebook", kind: "productivity", summary: "整理项目笔记并发布更新", runtime: "RUNTIME_HOSTED", latestVersion: "1.2.0" },
    { id: "observatory", name: "Observatory", package: "@demo/observatory", kind: "search", summary: "查询服务指标和事件记录", runtime: "RUNTIME_REMOTE", latestVersion: "2.0.1" },
  ];
  const tools = [
    { name: "search", description: "检索记录", permission: "PERMISSION_ALLOW", readOnly: true, inputSchemaJson: "{}" },
    { name: "publish", description: "发布笔记", permission: "PERMISSION_ASK", readOnly: false, inputSchemaJson: "{}" },
  ];
  const versions = plugins.map((p) => ({
    pluginId: p.id, version: p.latestVersion, review: "REVIEW_APPROVED", tools, permissions: ["storage"],
    credentials: [{ name: "token", label: "API token", kind: "secret", required: false }], manifestJson: "{}",
  }));
  const install = (plugin: typeof plugins[number]): Install => ({
    id: "install-" + plugin.id, pluginId: plugin.id, version: plugin.latestVersion, scope: "SCOPE_USER", ownerId: userId,
    enabled: true, agentsDefault: false, agents: {}, credentials: [], auth: "AUTH_STATE_NONE", revision: "1",
  });
  const installs = [install(plugins[0])];
  const approvals = [{
    id: "approval-1", appId, installId: installs[0].id, pluginId: plugins[0].id, callerId: reviewMachine, ownerId: userId,
    tool: "publish", argumentsJson: '{"title":"部署说明"}', state: "APPROVAL_STATE_PENDING", createTime: now(),
    expireTime: new Date(Date.now() + 3600000).toISOString(),
  }];
  approvals.push({ ...approvals[0], id: "approval-2", tool: "withdrawn", state: "APPROVAL_STATE_CANCELLED" });
  // Enough history to try page two and find a caller beyond the first hundred.
  const older = Date.now() - 86400000;
  for (let n = 1; n <= 101; n++) approvals.push({ ...approvals[0], id: "history-" + n,
    createTime: new Date(older - n * 60000).toISOString(), state: "APPROVAL_STATE_DONE", tool: "read-" + n,
    callerId: n === 101 ? "machine_00000000-0000-4000-8000-000000000101" : reviewMachine });
  approvals.push({ ...approvals.at(-1)!, id: "team-history", ownerId: "another-owner", tool: "team-only" });
  const policies: Policy[] = [{ pluginId: plugins[0].id, allowed: true, pinnedVersion: "" }];
  const sources = [{ id: "demo", url: "https://example.com/catalog.json", trusted: true, syncTime: now(), syncError: "" }];
  const events = [{ id: "event-1", occurTime: now(), actorKind: "user", actorId: userId, action: "plugin.install", resourceType: "install", resourceId: installs[0].id, outcome: "success", attrsJson: "{}" }];
  const content = berthContent();
  let idle = 2;
  return async (req, res) => {
    const json = (value: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(value));
    };
    const url = new URL(req.url ?? "/", "http://localhost");
    const [, state, path] = /^(?:\/look-(\w+))?\/v1\/(.*)$/.exec(url.pathname) ?? [];
    const operator = state !== "viewer";
    const visible = <T>(items: T[]) => state === "empty" ? [] : items;
    if (req.headers.authorization !== (state === "separate" ? "Bearer look-berth" : "Bearer look")) return json({}, 401);
    if (state === "denied") return json({}, 403);
    if (state === "error") return json({}, 503);
    if (state === "slow" && path !== "console/me") return;
    if (path === "console/enrollments") return enrollments.handle(req,res,url,state ?? "",operator);
    if (path === "console/me") return json({ userId, appId, operator, admin: operator, canEnroll: operator });
    if (!operator && path.startsWith("console/")) return json({}, 403);
    const method = req.method;
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const answer = path.startsWith("console/app/") && content(method ?? "", path.slice("console/app/".length), url.searchParams, body, state === "empty");
    if (answer) return json(answer[1], answer[0]);
    const [, id, sub, key] = path.replace(/^console\/(app\/)?/, "").split("/");
    const plugin = plugins.find((p) => p.id === (id ?? body.pluginId));
    if (path === "console/plugins:addRemote" || path === "console/plugins:import") {
      // Never unpack an uploaded package or contact a remote host in a preview.
      const pluginId = body.pluginId || "sample-" + plugins.length;
      const version = body.version || "1.0.0";
      if (versions.some((v) => v.pluginId === pluginId && v.version === version)) return json({ message: "Duplicate version" }, 409);
      if (!plugin) plugins.push({
        id: pluginId, name: pluginId, package: pluginId, kind: "preview", summary: "预览插件",
        latestVersion: "", runtime: path.endsWith(":import") ? "RUNTIME_HOSTED" : "RUNTIME_REMOTE",
      });
      const draft = { ...versions[0], pluginId, version, review: "REVIEW_PENDING" };
      versions.push(draft);
      return json(draft);
    }
    if (path === "console/plugins") return json({ plugins: visible(plugins) });
    if (path === "plugins") return json({ plugins: visible(plugins.filter((p) => p.latestVersion)) });
    if (path.startsWith("plugins/") && plugin) return json({ plugin, checksExpectedVersion: true, version: versions.find((v) => v.pluginId === plugin.id && v.version === plugin.latestVersion) });
    if (path === "installs") {
      if (method === "GET") return json({ installs: visible(installs) });
      if (body.expectedVersion && body.expectedVersion !== plugin?.latestVersion) return json({ message: "The offered version changed." }, 409);
      if (!plugin || installs.some((i) => i.pluginId === plugin.id)) return json({ message: "Invalid installation" }, 409);
      const item = { ...install(plugin), enabled: !body.disabled, scope: body.scope, ownerId: body.organizationId || userId };
      installs.push(item);
      return json(item);
    }
    if (path.startsWith("installs/")) {
      const item = installs.find((i) => i.id === id);
      if (!item) return json({}, 404);
      if (sub === "tools") return json({ tools });
      if (sub === "credentials") {
        item.credentials = (item.credentials ?? []).filter((k) => k !== key);
        if (method === "PUT") item.credentials.push(key);
      } else if (method === "DELETE") {
        installs.splice(installs.indexOf(item), 1);
        return json({});
      } else if (method === "PATCH") {
        if (String(body.revision) !== item.revision) return json({ message: "Revision conflict" }, 409);
        const agents = { ...item.agents, ...body.agents };
        for (const agent of body.clearAgents ?? []) delete agents[agent];
        Object.assign(item, body, { agents });
      } else return json({}, 404);
      item.revision = String(Number(item.revision) + 1);
      return json(item);
    }
    if (path === "approvals" || path === "console/app/approvals") {
      const app = path.startsWith("console/");
      const state = url.searchParams.get("state") || (!app && url.searchParams.get("all") !== "true" ? "APPROVAL_STATE_PENDING" : "");
      const caller = url.searchParams.get("callerId"), after = url.searchParams.get("cursor");
      const limit = Number(url.searchParams.get("limit") || 100);
      const rows = visible(approvals.filter(a => (app || a.ownerId === userId) && (!state || a.state === state) && (!caller || a.callerId === caller)))
        .sort((a, b) => b.createTime.localeCompare(a.createTime) || b.id.localeCompare(a.id));
      const start = after ? rows.findIndex(a => a.id === after) + 1 : 0;
      if (after && !start) return json({ message: "Unknown approval cursor" }, 400);
      const page = rows.slice(start, start + limit);
      return json({ approvals: page, paginationSupported: true, ...(start + page.length < rows.length && { nextCursor: page.at(-1)!.id }) });
    }
    if (path.endsWith(":decide")) {
      const approval = approvals.find((a) => id === a.id + ":decide");
      if (!approval || (!path.startsWith("console/app/") && approval.ownerId !== userId)) return json({}, 404);
      if (approval.state !== "APPROVAL_STATE_PENDING") return json({}, 400);
      return json(Object.assign(approval, { state: body.approve ? "APPROVAL_STATE_DONE" : "APPROVAL_STATE_DENIED", reason: body.reason, decidedBy: userId }));
    }
    if (path === "console/hosted") return json({ mode: "isle", isolation: "shared", network: "deny", max_cells: 8, idle_seconds: 300, local_cells: idle, active_calls: 0 });
    if (path === "console/hosted:reap" && method === "POST") {
      const local_cells = idle;
      idle = 0;
      return json({ local_cells, shared_cells: 0 });
    }
    if (path === "console/app/audit") return json({ events: visible(events) });
    if (path === "console/app/plugins") return json({ plugins: visible(policies) });
    if (path.startsWith("console/app/plugins/") && plugin) {
      const policy = policies.find((p) => p.pluginId === id) ?? { pluginId: id, allowed: false, pinnedVersion: "" };
      if (!policies.includes(policy)) policies.push(policy);
      return json(Object.assign(policy, body));
    }
    if (path === "console/sources") {
      if (method === "GET") return json({ sources: visible(sources) });
      const source = { ...body, id: crypto.randomUUID() };
      sources.push(source);
      return json(source);
    }
    if (path.startsWith("console/sources/")) {
      const source = sources.find((s) => s.id === id.split(":")[0]);
      if (!source) return json({}, 404);
      if (method === "DELETE") sources.splice(sources.indexOf(source), 1);
      else source.syncTime = now();
      return json({ source, added: [], skipped: [] });
    }
    if (path.startsWith("console/plugins/") && plugin) {
      const found = versions.filter((v) => v.pluginId === id);
      if (method === "GET") return json({ versions: visible(found) });
      const version = found.find((v) => decodeURIComponent(key) === v.version + ":review");
      if (version) {
        if (body.review === "REVIEW_APPROVED") plugin.latestVersion = version.version;
        return json(Object.assign(version, { review: body.review, reviewNote: body.note }));
      }
    }
    return json({ message: "Not available in preview" }, 404);
  };
}
