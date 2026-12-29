import { isAgentStatus, pageFromArray, pageSize } from "../modules/fleet/src/agent-page.ts";
import type { Agent as FleetAgent } from "../modules/fleet/src/api";
import { fleetHistory } from "./fleet-history.ts";
import type { Connect } from "vite";

// A local process and an Atoll sandbox. Changes live only in this preview
// server. No workspace is opened and no prompt is sent to a model.
const models = ["weir/review", "weir/assistant"];
const templates = ["go", "python"];
const capacity = 4;
const ago = (seconds = 0) => new Date(Date.now() - seconds * 1000).toISOString();
const event = (type: string, text = "", seconds = 0) => ({ type, text, at: ago(seconds) });
const MiB = 1024 ** 2;

export const reviewLease = "0190a1b2-0000-7000-8000-0000000000a2";
export const reviewMachine = "machine_0190a1b2-0000-7000-8000-0000000000a1";

interface Agent {
  berthMachineId?: string;
  id: string;
  name: string;
  model: string;
  workspace: string;
  node?: string;
  template?: string;
  pid: number;
  status: "running" | "busy" | "stopped";
  events: ReturnType<typeof event>[];
}

function reading(agent: Agent): FleetAgent {
  if (!agent.pid) return { ...agent, session: "" };
  const samples = [9, 8, 17, 12, 18, 22, 12, 6, 14, 10, 9, 12].map((cpu, i) => {
    const at = ago((11 - i) * 2);
    const container = agent.template ? { at, cpu: cpu * 3, cpuLimit: 2, memory: (120 + i * 2) * MiB, memoryLimit: 512 * MiB, pids: 6, readBytes: 18 * MiB, writeBytes: 4 * MiB } : undefined;
    return { at, cpu, rss: (58 + i + cpu) * MiB, processes: 3, container };
  });
  return { ...agent, session: "", samples, assignedNode: agent.node ? "worker-east" : undefined, sandboxId: agent.template ? (agent.id === "review" ? reviewLease : "sandbox-" + agent.id) : undefined };
}

export function fleet(): Connect.NextHandleFunction {
  const agents: Agent[] = [
    { id: "review", berthMachineId: reviewMachine, name: "代码审阅", model: models[0], workspace: "/work", node: "auto", template: "go", pid: 1408, status: "running", events: [event("node.assigned", "worker-east", 80), event("sandbox.created", reviewLease, 78), event("assistant.message", "已检查路由配置，发现一条重复的规则。", 40)] },
    { id: "docs", name: "文档整理", model: models[1], workspace: "/work/docs", pid: 1462, status: "busy", events: [event("user.message", "整理本周的发布记录。", 15), event("run.started", "", 14)] },
    { id: "checks", name: "回归测试", model: models[0], workspace: "/work", pid: 0, status: "stopped", events: [] },
    ...Array.from({ length: 22 }, (_, i): Agent => {
      const batch = String(i + 1).padStart(2, "0");
      return { id: "regression-" + batch, name: "离线巡检 " + batch, model: models[1], workspace: "/work/checks/" + batch, pid: 0, status: "stopped", events: [] };
    }),
  ];
  const admission = { paused: false, limit: 0, starting: 0, failures: 0, timeouts: 0 };
  const histories = { normal: fleetHistory(), empty: fleetHistory(true) };
  const empty: Agent[] = [];
  let serial = 0;
  return async (req, res) => {
    const json = (data: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    };
    const url = new URL(req.url ?? "/", "http://localhost");
    const [, state, path, id, action] = /^(?:\/look-(\w+))?\/api\/(info|agents|tasks|audit|nodes)(?:\/([^/]+)(?:\/([^/]+))?)?$/.exec(url.pathname) ?? [];
    if (req.headers.authorization !== "Bearer look") return json({ error: "unauthorized" }, 401);
    if (state === "denied") return json({ error: "forbidden" }, 403);
    const history = histories[state === "empty" ? "empty" : "normal"];
    const list = state === "empty" ? empty : agents;
    const active = list.filter((a) => a.pid && a.node).length;
    if (path === "nodes") {
      if (req.method !== "POST" || id !== "worker-east" || !["pause", "resume", "limit", "reset"].includes(action ?? "")) return json({ error: "unknown node" }, 404);
      if (action === "limit") {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        let limit: unknown;
        try { limit = JSON.parse(raw).limit; } catch { return json({ error: "invalid JSON" }, 400); }
        if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > capacity) return json({ error: "invalid worker capacity limit" }, 400);
        admission.limit = limit;
      } else if (action === "reset") admission.limit = 0;
      else admission.paused = action === "pause";
      history.node(id, action!);
      res.writeHead(204).end();
      return;
    }
    if (path === "info") {
      const nodes = [
        { id: "worker-east", online: true, active, capacity, admission, shared: false, models, templates, lastSeen: ago(2) },
        { id: "worker-west", online: false, active: 0, capacity: 2, models, templates, lastSeen: ago(600) },
      ];
      return json({ root: "/work", storage: "postgres", models, templates, nodes });
    }
    if (state === "slow") return;
    if (path === "tasks" || path === "audit") {
      if (id || req.method !== "GET") return json({ error: "not found" }, 404);
      if (state === "error") return json({ error: "History storage unavailable" }, 503);
      const page = history.read(path, url.searchParams);
      return json(page.body, page.status);
    }
    if (state === "error") return json({ error: "无法读取 Agent 列表。" }, 500);
    const agent = list.find((a) => a.id === id);
    if (!path || (id && !agent)) return json({ error: "agent not found" }, 404);
    if (req.method === "GET") {
      if (agent) return json(reading(agent));
      const rows = list.map(reading).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      const params = url.searchParams;
      if (!["q", "status", "assignedNode", "offset", "limit"].some(k => params.has(k))) return json(rows);
      const status = params.get("status") ?? "";
      if (status && !isAgentStatus(status)) return json({ error: "unknown agent status" }, 400);
      const limit = Number(params.get("limit") ?? pageSize), offset = Number(params.get("offset") ?? 0);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0) return json({ error: "invalid pagination" }, 400);
      const page = pageFromArray(rows, params.get("q") ?? "", offset, limit, status, params.get("assignedNode") ?? "");
      return json({ ...page, items: page.items.map(({ events: _events, samples, ...item }) => ({ ...item, samples: samples?.slice(-1) })) });
    }

    let body: Record<string, string>;
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      body = JSON.parse(raw || "{}");
      if (!body || Object.values(body).some((value) => typeof value !== "string")) return json({ error: "invalid JSON or request too large" }, 400);
    } catch {
      return json({ error: "invalid JSON or request too large" }, 400);
    }
    if ((!id && req.method === "POST") || (agent && req.method === "PUT")) {
      const { name, workspace, model, node, template, berthMachineId } = body;
      if (!name || !workspace || !model) return json({ error: "invalid name" }, 400);
      const saved: Agent = { id: id ?? "preview-" + ++serial, name, workspace, model, node, template, berthMachineId, pid: 0, status: "stopped", events: [] };
      if (agent) list[list.indexOf(agent)] = saved;
      else list.push(saved);
      history.log(saved.id, agent ? "update" : "create");
      return json(saved, agent ? 200 : 201);
    }
    if (!agent) return json({ error: "agent not found" }, 404);
    if (req.method === "DELETE") list.splice(list.indexOf(agent), 1);
    else if (action === "start" || action === "restart") {
      if (agent.node && !agent.pid && (admission.paused || active >= (admission.limit || capacity))) return json({ error: "no matching worker available" }, 503);
      agent.pid = 2000 + ++serial;
      agent.status = "running";
      agent.events.push(event("ready"));
    } else if (action === "stop") {
      agent.pid = 0;
      agent.status = "stopped";
      agent.events.push(event("process.stopped"));
    } else if (action === "prompt") {
      agent.status = "busy";
      history.submit(agent);
      const task = event("run.started", "模拟执行中");
      agent.events.push(event("user.message", body.text), task);
      setTimeout(() => {
        if (agent.events.at(-1) !== task) return;
        agent.status = "running";
        history.finish(agent.id, "completed");
        agent.events.push(event("assistant.message", "这是模拟任务，未访问文件或调用模型。"), event("run.completed"));
      }, 8000).unref();
    } else if (action === "abort") {
      agent.status = "running";
      history.finish(agent.id, "aborted");
      agent.events.push(event("run.aborted"));
    } else return json({ error: "unknown action" }, 404);
    if (req.method === "DELETE" || action === "stop" || action === "restart") history.finish(agent.id, "interrupted");
    history.log(agent.id, req.method === "DELETE" ? "delete" : action);
    res.writeHead(204).end();
  };
}
