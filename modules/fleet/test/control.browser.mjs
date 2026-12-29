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
