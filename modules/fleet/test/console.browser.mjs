import { fixtureBrandArt } from "../../../test/brand-art.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, preview } from "vite";

test("Fleet in Deck: lifecycle, metrics, events and node placement", async (t) => {
  const outDir = await mkdtemp(path.join(tmpdir(), "deck-fleet-"));
  const configFile = path.resolve(import.meta.dirname, "../../../look/vite.config.ts");
  const options = { configFile, plugins: [fixtureBrandArt()], logLevel: "error", build: { outDir, emptyOutDir: true, reportCompressedSize: false } };
  let server;
  t.after(async () => {
    await server?.close();
    await rm(outDir, { recursive: true });
  });
  await build(options);
  server = await preview({ ...options, preview: { port: 0 } });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: "zh-CN", reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  const errors = [];
  const actions = [];
  let agent;
  const info = { storage: "memory", root: "/work", models: ["model-a", "model-b"] };
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/fleet/**", async (route) => {
    const request = route.request();
    if (request.headers().authorization !== "Bearer look") return route.fulfill({ status: 401 });
    const path = new URL(request.url()).pathname.slice("/api/fleet".length);
    if (path === "/api/info") return route.fulfill({ json: info });
    if (request.method() === "GET") {
      if (path === "/api/agents") return route.fulfill({ json: agent ? [agent] : [] });
      return agent ? route.fulfill({ json: agent }) : route.fulfill({ status: 404 });
    }
    actions.push([request.method(), path, request.postData()]);
    if (request.method() === "DELETE") agent = undefined;
    else if (path === "/api/agents" || request.method() === "PUT") {
      agent = { id: "abc", status: "stopped", pid: 0, ...request.postDataJSON() };
      return route.fulfill({ json: agent });
    } else {
      const action = path.split("/").pop();
      agent.status = action === "prompt" ? "busy" : action === "stop" ? "stopped" : "running";
      agent.pid = action === "stop" ? 0 : 42;
      agent.session = "sample";
      agent.samples = [0, 1, 2].map((v) => ({
        rss: 1048576 * (v + 10),
        cpu: v,
        at: new Date(Date.now() + v * 1000).toISOString(),
        processes: 1,
      }));
      agent.events = [
        { type: "tool.started", text: "Read", at: new Date().toISOString() },
        { type: "berth.connected", text: "3", at: new Date().toISOString() },
        { type: "approval.pending", text: "mcp__berth__notes__send · t1", at: new Date().toISOString() },
        { type: "approval.done", text: "mcp__berth__notes__send · t1", at: new Date().toISOString() },
      ];
      if (agent.node) agent.assignedNode = "worker-a";
      if (agent.template) {
        agent.sandboxId = "sandbox-123";
        agent.samples.forEach((sample, i) => {
          sample.container = {
            at: new Date(Date.now() - 3000 * (2 - i)).toISOString(),
            cpu: [null, 83.1, 34.5][i],
            memory: [80, 164, 124][i] * 1048576,
            memoryLimit: 512 * 1048576,
            cpuLimit: 2,
            pids: 9,
            readBytes: 1536,
            writeBytes: 5242880,
          };
        });
        agent.events.unshift(
          { type: "node.assigned", assignedNode: agent.assignedNode, at: new Date().toISOString() },
          { type: "sandbox.created", sandboxId: agent.sandboxId, at: new Date().toISOString() },
        );
      }
    }
    return route.fulfill({ status: 204 });
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/fleet/agents`);
  const tab = (name) => page.getByRole("navigation", { name: "Agent 详情页面" }).getByRole("link", { name, exact: true }).click();
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  const field = (label) => page.getByRole("combobox", { name: label, exact: true });
  const option = (name) => page.getByRole("option", { name, exact: typeof name === "string" });
  const choose = async (field, name) => {
    await field.click();
    await option(name).click();
    await page.getByRole("listbox").waitFor({ state: "hidden" });
  };
  await page.getByText("调度存储 · 内存").waitFor();
  await click("新建 Agent");
  await page.getByLabel("名称").fill("测试实例");
  await choose(field("模型"), "model-b");
  await click("保存");
  const machine = "machine_0190a1b2-0000-7000-8000-0000000000a1";
  await click("插件与工具");
  await page.getByText(/请在 Agent 停止时编辑配置/).waitFor();
  await click("插件与工具");
  await click("编辑");
  const machineInput = page.getByLabel(/Berth 机器 ID/);
  await machineInput.fill("abc");
  await click("保存");
  assert.equal(await machineInput.evaluate((input) => input.validity.patternMismatch), true);
  await machineInput.fill(machine);
  await page.getByLabel("名称").fill("审阅");
  await click("保存");
  await click("启动");
  await tab("最近事件");
  await page.getByLabel("任务内容").fill("test");
  await click("发送任务");
  await click("取消任务");
  await page.getByText("Berth 已连接 · 可用工具数", { exact: true }).waitFor();
  await page.getByText("等待插件审批", { exact: true }).waitFor();
  await page.getByText("审批通过 · 已返回工具结果", { exact: true }).waitFor();
  await click("全部事件");
  await page.getByText("Read", { exact: true }).waitFor();
  await tab("资源采样");
  await page.getByRole("region", { name: "Agent 进程树" }).getByRole("img").first().waitFor();
  assert.equal(await page.getByRole("region", { name: "Agent 进程树" }).getByRole("img").count(), 2);
  async function capture(path) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path, fullPage: true, animations: "disabled" });
  }
  if (process.env.FLEET_SCREENSHOT) await capture(process.env.FLEET_SCREENSHOT);
  await page.setViewportSize({ width: 375, height: 800 });
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
  await t.test("Berth switches and approvals affect only the selected machine ID", async () => {
    await tab("运行信息");
    const writes = [];
    const install = {
      id: "one",
      pluginId: "docs",
      scope: "SCOPE_USER",
      ownerId: "operator",
      version: "1.0",
      revision: "8",
      enabled: true,
      agentsDefault: true,
      agents: { other: true, [machine]: false },
    };
    const pending = { pluginId: "docs", state: "APPROVAL_STATE_PENDING", callerId: machine, argumentsJson: '{"path":"notes"}' };
    let approvals = [
      { ...pending, id: "a", tool: "publish" },
      { ...pending, id: "b", tool: "delete" },
      { ...pending, id: "c", tool: "other-agent", callerId: "abc" },
      { ...pending, id: "d", tool: "done", state: "APPROVAL_STATE_DONE" },
    ];
    await page.route("**/api/berth/v1/**", async (route) => {
      const request = route.request();
      if (request.headers().authorization !== "Bearer look") return route.fulfill({ status: 401 });
      const path = new URL(request.url()).pathname.slice("/api/berth/v1/".length);
      if (request.method() === "GET") {
        if (path === "console/me") return route.fulfill({ json: { userId: "operator", organizationId: "team", organizationRoles: ["member"] } });
        if (path === "installs")
          return route.fulfill({ json: { installs: [
            install,
            { ...install, id: "two", pluginId: "disabled", enabled: false },
            { ...install, id: "three", scope: "SCOPE_ORG", ownerId: "team" },
          ] } });
        if (path === "installs/one/tools")
          return route.fulfill({ json: { tools: [{ name: "docs__read", permission: "PERMISSION_ASK" }] } });
        if (path === "approvals") return route.fulfill({ json: { approvals } });
        return route.continue();
      }
      const body = request.postDataJSON();
      writes.push([request.method(), path, body]);
      if (path === "installs/one") {
        install.revision = String(Number(install.revision) + 1);
        if (writes.length === 1) return route.fulfill({ status: 409, json: { message: "BERTH_CONFLICT" } });
        Object.assign(install.agents, body.agents);
        return route.fulfill({ json: install });
      }
      approvals = approvals.filter((a) => "approvals/" + a.id + ":decide" !== path);
      return route.fulfill({ json: { state: body.approve ? "APPROVAL_STATE_DONE" : "APPROVAL_STATE_DENIED" } });
    });
    await click("插件与工具");
    const panel = page
      .locator("section")
      .filter({ has: page.getByRole("button", { name: "插件与工具" }) })
      .last();
    assert.equal(await panel.getByRole("link", { name: "进入 Berth" }).getAttribute("href"), "#/berth");
    await panel.getByText("插件已全局停用", { exact: false }).waitFor();
    await panel.getByText("组织 · team · 只读").waitFor();
    await panel.getByText("个人 · operator").first().waitFor();
    assert.equal(await panel.getByRole("button", { name: "关联插件", exact: true }).count(), 1);
    await panel.getByText("工具与生效权限").first().click();
    await panel.getByText("docs__read").waitFor();
    await panel.getByText("需要审批").waitFor();
    await click("关联插件");
    await panel.getByText("BERTH_CONFLICT").waitFor();
    await click("关联插件");
    await click("禁用关联");
    await panel.getByRole("group", { name: "docs · 个人 · operator" }).getByText("单独设置 · 未关联").waitFor();
    assert.equal(await panel.getByText("other-agent").count(), 0);
    assert.equal(await panel.getByText("done", { exact: true }).count(), 0);
    const publish = panel.getByRole("listitem").filter({ hasText: "publish" });
    await publish.getByRole("button", { name: "允许一次" }).click();
    await click("取消");
    assert.equal(writes.length, 3);
    await publish.getByRole("button", { name: "允许一次" }).click();
    await click("确认执行");
    await publish.waitFor({ state: "detached" });
    await click("拒绝");
    await click("确认拒绝");
    await panel.getByText(/没有此 Agent 的请求/).waitFor();
    assert.deepEqual(writes, [
      ["PATCH", "installs/one", { revision: "8", agents: { [machine]: true } }],
      ["PATCH", "installs/one", { revision: "9", agents: { [machine]: true } }],
      ["PATCH", "installs/one", { revision: "10", agents: { [machine]: false } }],
      ["POST", "approvals/a:decide", { approve: true, reason: "" }],
      ["POST", "approvals/b:decide", { approve: false, reason: "" }],
    ]);
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
    await click("插件与工具");
  });
  for (const action of ["重启", "停止", "删除"]) {
    await click(action);
    await page.getByRole("dialog").getByRole("button", { name: action }).click();
  }
  await page.getByText("还没有 Agent").waitFor();
  assert.deepEqual(
    actions.map(([method, path]) => method + " " + path),
    [
      "POST /api/agents",
      "PUT /api/agents/abc",
      ...["start", "prompt", "abort", "restart", "stop"].map((a) => "POST /api/agents/abc/" + a),
      "DELETE /api/agents/abc",
    ],
  );
  assert.deepEqual(JSON.parse(actions[1][2]), { name: "审阅", workspace: "/work", model: "model-b", berthMachineId: machine });
  assert.deepEqual(JSON.parse(actions[3][2]), { text: "test" });
  await t.test("node placement and sandbox templates", async () => {
    const worker = {
      id: "worker-a",
      online: true,
      active: 1,
      capacity: 3,
      models: ["model-b"],
      templates: ["python"],
      lastSeen: new Date().toISOString(),
    };
    info.storage = "postgres";
    info.nodes = [
      worker,
      { ...worker, id: "worker-b", models: ["model-a"], templates: ["go"] },
      { ...worker, id: "worker-c", online: false },
    ];
    info.templates = ["local-template"];
    await click("刷新数据");
    await page.getByText("调度存储 · PostgreSQL").waitFor();
    await click("新建 Agent");
    const node = field("执行节点");
    const model = field("模型");
    const template = field("执行环境");
    const workspace = page.locator("input[name=workspace]");
    await template.click();
    await option("Atoll 沙箱 · local-template").waitFor();
    await page.keyboard.press("Escape");
    await node.click();
    assert(await option(/^worker-c/).isDisabled());
    await page.keyboard.press("Escape");
    await workspace.fill("/work/project-A");
    await choose(template, "Atoll 沙箱 · local-template");
    await choose(template, "只读工作目录");
    assert.equal(await workspace.inputValue(), "/work/project-A");
    await choose(node, /^worker-a/);
    assert.match(await model.innerText(), /model-b/);
    assert.equal(await workspace.inputValue(), ".");
    await workspace.fill("example");
    await choose(template, "Atoll 沙箱 · python");
    await choose(template, "只读工作目录");
    await choose(node, "本机");
    assert.equal(await workspace.inputValue(), "/work/project-A");
    await choose(node, /^worker-a/);
    assert.equal(await workspace.inputValue(), "example");
    await page.getByLabel("名称").fill("远程测试");
    await click("保存");
    await click("编辑");
    assert.deepEqual(JSON.parse(actions.at(-1)[2]), { name: "远程测试", workspace: "example", model: "model-b", node: "worker-a" });
    assert.match(await node.innerText(), /worker-a/);
    assert.equal(await workspace.inputValue(), "example");
    await choose(node, /^自动调度/);
    await template.click();
    await option("Atoll 沙箱 · python").waitFor();
    assert.equal(await option("Atoll 沙箱 · go").count(), 0);
    await option("Atoll 沙箱 · python").click();
    await page.getByRole("listbox").waitFor({ state: "hidden" });
    assert.equal(await workspace.count(), 0);
    await choose(model, "model-a");
    assert(await page.getByRole("button", { name: "保存" }).isDisabled());
    await choose(model, "model-b");
    await click("保存");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByText("Atoll 沙箱 · python", { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(actions.at(-1)[2]), {
      name: "远程测试",
      workspace: "/work",
      model: "model-b",
      node: "auto",
      template: "python",
    });
    await click("启动");
    await tab("最近事件");
    await click("全部事件");
    await page.getByText("已创建沙箱").waitFor();
    await page.getByText("节点 · worker-a", { exact: true }).waitFor();
    await tab("资源采样");
    await page.getByText("调度存储 · PostgreSQL").waitFor();
    const box = page.getByRole("region", { name: "Atoll 工作容器" });
    const summary = page.getByRole("region", { name: "资源汇总" });
    const assertTotals = async (...texts) => {
      const href = page.url();
      await page.goto(href.split("#")[0] + "#/fleet");
      for (const text of texts) await summary.getByText(text).first().waitFor();
      await page.goto(href);
      await box.waitFor();
    };
    await box.getByText("上限 2 核").waitFor();
    await box.getByText("上限 512.0 MiB").waitFor();
    await box.getByText("1.5 KiB").waitFor();
    await box.getByText("5.0 MiB").waitFor();
    assert.equal(await box.getByRole("img").count(), 2);
    assert.equal(await page.getByRole("region", { name: "Agent 进程树" }).getByRole("img").count(), 2);
    await assertTotals("34.5%", "124.0 MiB", "12.0 MiB");
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
    if (process.env.FLEET_REMOTE_SCREENSHOT) {
      await page.setViewportSize({ width: 1380, height: 960 });
      await capture(process.env.FLEET_REMOTE_SCREENSHOT);
    }
    const last = agent.samples.at(-1);
    last.container.cpu = null;
    await click("刷新数据");
    await box.getByText(/CPU 待计算/).waitFor();
    await assertTotals("—", "124.0 MiB");
    for (const s of agent.samples) s.container.at = new Date(Date.parse(s.container.at) - 30000).toISOString();
    await click("刷新数据");
    await box.getByText(/采样已过期/).waitFor();
    await assertTotals("—");
    delete last.container;
    await click("刷新数据");
    await box.getByText(/暂无容器采样/).waitFor();
    await assertTotals(/容器采样不完整/);
    for (const s of agent.samples) delete s.container;
    await click("刷新数据");
    await box.getByText(/等待 Atoll 返回容器指标/).waitFor();
    assert.equal(await box.getByRole("img").count(), 0);
    await assertTotals("12.0 MiB");
    await tab("运行信息");
    assert.equal(await page.getByRole("link", { name: "查看所在节点" }).getAttribute("href"), "#/fleet/nodes?node=worker-a");
    assert.equal(await page.getByRole("link", { name: "查看执行器" }).getAttribute("href"), "#/crew?node=worker-a");
    assert.equal(await page.getByRole("link", { name: "查看沙箱租约" }).getAttribute("href"), "#/atoll?lease=sandbox-123");
    await page.getByRole("link", { name: "查看容器指标" }).click();
    await page.getByText(/未找到此运行中租约/).waitFor();
    assert.equal(await page.getByRole("meter").count(), 0);
    await page.goBack();
    await page.getByText("sandbox-123", { exact: true }).waitFor();
  });
  await t.test("offline workers keep valid placements editable", async () => {
    agent = { id: "abc", name: "offline", status: "stopped", node: "worker-c", model: "model-b", workspace: "demo", pid: 0, berthMachineId: machine };
    await page.reload();
    await click("编辑");
    await page.getByLabel("名称").fill("renamed");
    await page.getByLabel(/Berth 机器 ID/).fill("");
    await page.getByText(/节点离线，可保存配置/).waitFor();
    await click("保存");
    await page.getByRole("heading", { name: "renamed" }).waitFor();
    assert.deepEqual(JSON.parse(actions.at(-1)[2]), { name: "renamed", workspace: "demo", node: "worker-c", model: "model-b" });
  });
  await t.test("English agent management, deep links and missing selection", async () => {
    const en = await browser.newPage({ locale: "en-US", viewport: { width: 375, height: 800 } });
    try {
      const base = new URL(page.url()).origin;
      en.setDefaultTimeout(15_000);
      await en.goto(base + "/#/fleet?agent=missing");
      await en.getByRole("heading", { name: "Agent details" }).waitFor();
      await en.getByText(/Agent not found/).waitFor();
      assert.equal(await en.locator("article").count(), 0);
      await en.getByRole("link", { name: "Back to agent directory" }).click();
      await en.getByRole("region", { name: "Agent list" }).getByRole("link", { name: /代码审阅/ }).click();
      await en.waitForURL((url) => url.hash.startsWith("#/fleet/agents?agent=") && !url.hash.endsWith("missing"));
      await en.reload();
      await en.getByRole("button", { name: "Plugins and tools" }).waitFor();
      await en.getByRole("link", {name:"Resource samples", exact:true}).click();
      await en.getByRole("region", { name: "Agent process tree" }).waitFor();
      await en.getByRole("link", {name:"Runtime",exact:true}).click();
      await en.getByRole("link", { name: "View lease" }).click();
      await en.waitForURL((url) => url.hash.startsWith("#/atoll?lease="));
      const lease = en.url().split("?lease=")[1];
      await en.locator("main").getByText(lease, { exact: true }).first().waitFor();
      await en.getByRole("link", { name: "Metrics", exact: true }).click();
      await en.waitForURL((url) => url.hash === "#/isle?lease=" + lease);
      await en.getByRole("heading", { name: "Resource usage" }).waitFor();
      assert.equal(await en.getByRole("link", { name: "View lease" }).getAttribute("href"), "#/atoll?lease=" + lease);
      await en.goto(base + "/#/fleet?agent=review");
      await en.getByRole("link", { name:"Back to agent directory" }).click();
      await en.getByRole("button", { name: "New agent" }).click();
      await en.getByLabel("Name", { exact: true }).waitFor();
      assert.equal(await en.evaluate(() => document.body.scrollWidth <= innerWidth), true);
    } finally {
      await en.close();
    }
  });
  await t.test("without Berth, editing an Agent preserves its existing binding", async () => {
    await page.route("**/config.json", async (route) => {
      const config = await (await route.fetch()).json();
      delete config.services.berth;
      return route.fulfill({ json: config });
    });
    agent = { id: "abc", name: "审阅", status: "stopped", model: "model-b", workspace: "/work", pid: 0, berthMachineId: machine };
    await page.reload();
    await click("编辑");
    assert.equal(await page.getByLabel(/Berth 机器 ID/).count(), 0);
    await click("保存");
    await page.getByRole("dialog").waitFor({state:"detached"});
    assert.equal(await page.getByRole("button", { name: "插件与工具" }).count(), 0);
    assert.equal(JSON.parse(actions.at(-1)[2]).berthMachineId, machine);
  });
  assert.deepEqual(errors, []);
});
