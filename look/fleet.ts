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

function reading(agent: Agent) {
  if (!agent.pid) return agent;
  const samples = [9, 8, 17, 12, 18, 22, 12, 6, 14, 10, 9, 12].map((cpu, i) => {
    const at = ago((11 - i) * 2);
    const container = agent.template ? { at, cpu: cpu * 3, cpuLimit: 2, memory: (120 + i * 2) * MiB, memoryLimit: 512 * MiB, pids: 6, readBytes: 18 * MiB, writeBytes: 4 * MiB } : undefined;
    return { at, cpu, rss: (58 + i + cpu) * MiB, processes: 3, container };
  });
  return { ...agent, samples, assignedNode: agent.node ? "worker-east" : undefined, sandboxId: agent.template ? (agent.id === "review" ? reviewLease : "sandbox-" + agent.id) : undefined };
}

export function fleet(): Connect.NextHandleFunction {
  const agents: Agent[] = [
    { id: "review", berthMachineId: reviewMachine, name: "代码审阅", model: models[0], workspace: "/work", node: "auto", template: "go", pid: 1408, status: "running", events: [event("node.assigned", "worker-east", 80), event("sandbox.created", reviewLease, 78), event("assistant.message", "已检查路由配置，发现一条重复的规则。", 40)] },
    { id: "docs", name: "文档整理", model: models[1], workspace: "/work/docs", pid: 1462, status: "busy", events: [event("user.message", "整理本周的发布记录。", 15), event("run.started", "", 14)] },
    { id: "checks", name: "回归测试", model: models[0], workspace: "/work", pid: 0, status: "stopped", events: [] },
  ];
  const empty: Agent[] = [];
  let serial = 0;
  return async (req, res) => {
    const json = (data: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    };
    const [, state, path, id, action] = /^(?:\/look-(\w+))?\/api\/(info|agents)(?:\/([^/]+)(?:\/([^/]+))?)?$/.exec(req.url ?? "") ?? [];
    if (req.headers.authorization !== "Bearer look") return json({ error: "unauthorized" }, 401);
    if (state === "denied") return json({ error: "forbidden" }, 403);
    const list = state === "empty" ? empty : agents;
    const active = list.filter((a) => a.pid && a.node).length;
    if (path === "info") {
      const nodes = [
        { id: "worker-east", online: true, active, capacity, models, templates, lastSeen: ago(2) },
        { id: "worker-west", online: false, active: 0, capacity: 2, models, templates, lastSeen: ago(600) },
      ];
      return json({ root: "/work", storage: "postgres", models, templates, nodes });
    }
    if (state === "slow") return;
    if (state === "error") return json({ error: "无法读取 Agent 列表。" }, 500);
    const agent = list.find((a) => a.id === id);
    if (!path || (id && !agent)) return json({ error: "agent not found" }, 404);
    if (req.method === "GET") return json(agent ? reading(agent) : list.map(reading));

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
      return json(saved, agent ? 200 : 201);
    }
    if (!agent) return json({ error: "agent not found" }, 404);
    if (req.method === "DELETE") list.splice(list.indexOf(agent), 1);
    else if (action === "start" || action === "restart") {
      if (agent.node && !agent.pid && active >= capacity) return json({ error: "no matching worker available" }, 503);
      agent.pid = 2000 + ++serial;
      agent.status = "running";
      agent.events.push(event("ready"));
    } else if (action === "stop") {
      agent.pid = 0;
      agent.status = "stopped";
      agent.events.push(event("process.stopped"));
    } else if (action === "prompt") {
      agent.status = "busy";
      const task = event("run.started", "模拟执行中");
      agent.events.push(event("user.message", body.text), task);
      setTimeout(() => {
        if (agent.events.at(-1) !== task) return;
        agent.status = "running";
        agent.events.push(event("assistant.message", "这是模拟任务，未访问文件或调用模型。"), event("run.completed"));
      }, 8000).unref();
    } else if (action === "abort") {
      agent.status = "running";
      agent.events.push(event("run.aborted"));
    } else return json({ error: "unknown action" }, 404);
    res.writeHead(204).end();
  };
}
