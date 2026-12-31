import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "../../../test/integration.ts";

test("worker admission and exact assignments round-trip through Deck", async t => {
  const assignments = [];
  const page = await openDeck(t, "fleet/nodes?node=worker-east", async p => {
    p.on("request", req => {
      const url = new URL(req.url());
      if (url.pathname === "/api/fleet/api/agents") assignments.push(url.searchParams.get("assignedNode"));
    });
  }, "zh-CN");
  const click = name => page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("spinbutton", { name: "容量上限" }).fill("2");
  await click("应用上限");
  await page.getByText("当前上限 2", { exact: true }).waitFor();
  await click("暂停调度");
  await click("恢复调度");
  await page.getByRole("button", { name: "暂停调度" }).waitFor();
  assert.ok(await page.getByText("当前上限 2", { exact: true }).isVisible());
  await click("恢复默认容量");
  await page.getByText("跟随节点容量", { exact: true }).waitFor();
  assert.ok(assignments.includes("worker-east"));
});

test("batch controls require explicit selection and refresh after both actions", async t => {
  const writes = [];
  const page = await openDeck(t, "fleet/agents?q=regression-22", async p => {
    p.on("request", req => {
      if (req.method() === "POST" && req.url().includes("/api/fleet/api/agents/")) writes.push(new URL(req.url()).pathname);
    });
  }, "zh-CN");
  const button = name => page.getByRole("button", { name, exact: true });
  for (const action of ["启动", "停止"]) {
    await button("批量" + action).click();
    assert.ok(await button("确认" + action + " (0)").isDisabled());
    await page.getByRole("checkbox", { name: /regression-22/ }).check();
    await button("确认" + action + " (1)").click();
    await page.getByText("已处理 1/1 · 失败 0").waitFor();
    await button("完成").click();
  }
  assert.deepEqual(writes, ["start", "stop"].map(action => "/api/fleet/api/agents/regression-22/" + action));
});

// down is an agent that Fleet will start again, as the route answers it.
const down = { id: "down", name: "nightly", model: "weir/review", workspace: "/work", pid: 0, session: "", status: "stopped", desired: "running", events: [],
  recovery: { state: "waiting", reason: "no_worker", attempts: 2, nextAt: "2030-01-01T00:00:00Z" } };

test("an agent that waits to be started again says so and can be stopped", async t => {
  const agent = { ...down };
  const writes = [];
  const page = await openDeck(t, "fleet/agents?agent=down", async p => {
    await p.route("**/api/fleet/api/agents**", r => r.fulfill({ json: [agent] }));
    await p.route("**/api/fleet/api/agents/down**", r => {
      if (r.request().method() === "GET") return r.fulfill({ json: agent });
      writes.push(new URL(r.request().url()).pathname);
      Object.assign(agent, { desired: "stopped", recovery: undefined });
      return r.fulfill({ status: 204 });
    });
  });
  const button = name => page.getByRole("button", { name, exact: true });
  await page.getByText("Waiting to restart").waitFor();
  await page.getByText(/No eligible worker or capacity · Failures in a row 2 · Next start/).waitFor();
  await page.goto(page.url().replace("?agent=down", ""));
  await button("Batch stop").click();
  await page.getByRole("checkbox", { name: /nightly/ }).waitFor();
  await page.goto(page.url() + "?agent=down");
  await button("Stop").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("It will not be started again by itself.").waitFor();
  await dialog.getByRole("button", { name: "Stop" }).click();
  await page.getByText("Stopped", { exact: true }).waitFor();
  assert.equal(await button("Stop").count(), 0);
  assert.deepEqual(writes, ["/api/fleet/api/agents/down/stop"]);
});

test("a failed poll keeps the typed task, and an agent stops without the control plane", async t => {
  let failing = false;
  const writes = [];
  const agent = { ...down, pid: 7, status: "running", recovery: undefined };
  const page = await openDeck(t, "fleet/agents?agent=down&tab=events", async p => {
    await p.route("**/api/fleet/api/info", r => r.fulfill({ json: { root: "/", models: ["weir/review"], controlPlane: { mode: "unavailable", ready: false, epoch: 1, since: "2026-01-01T00:00:00Z" } } }));
    await p.route("**/api/fleet/api/agents/down**", r => {
      if (r.request().method() !== "GET") {
        const action = r.request().url().split("/").pop();
        writes.push(action);
        Object.assign(agent, action === "abort" ? { status: "running" } : { status: "stopped", pid: 0 });
        return r.fulfill({ status: 204 });
      }
      return failing ? r.fulfill({ status: 502, json: { error: "bad gateway" } }) : r.fulfill({ json: agent });
    });
  });
  const button = name => page.getByRole("button", { name, exact: true });
  const task = page.getByRole("textbox", { name: "Task" });
  await task.fill("half a thought");
  failing = true;
  await page.getByRole("alert").getByText("bad gateway").waitFor();
  assert.equal(await task.inputValue(), "half a thought");
  failing = false;
  await page.getByRole("alert").getByText("bad gateway").waitFor({ state: "detached" });
  assert.equal(await task.inputValue(), "half a thought");
  await page.getByText(/You can still read the state, stop agents and cancel tasks/).waitFor();
  assert.ok(await button("Send task").isDisabled());
  assert.ok(await button("Restart").isDisabled());
  agent.status = "busy";
  await button("Cancel task").click();
  await button("Cancel task").waitFor({ state: "detached" });
  await button("Stop").click();
  await page.getByRole("dialog").getByRole("button", { name: "Stop" }).click();
  await button("Start").waitFor();
  assert.ok(await button("Start").isDisabled());
  assert.deepEqual(writes, ["abort", "stop"]);
});
