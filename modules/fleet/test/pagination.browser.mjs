import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "../../../test/integration.ts";

test("Fleet preserves directory filters and page across detail views, and opens off-page agents", async (t) => {
  const queries = [];
  const page = await openDeck(
    t,
    "fleet?agent=regression-22",
    async (p) => {
      p.on("request", (req) => {
        const url = new URL(req.url());
        if (url.pathname === "/api/fleet/api/agents") queries.push(url.searchParams);
      });
    },
    "zh-CN",
  );
  await page.getByRole("heading", { name: "离线巡检 22" }).waitFor();
  await page.waitForURL((u) => u.hash === "#/fleet/agents?agent=regression-22");
  await page.getByRole("link", { name: "返回 Agent 目录" }).click();
  const list = page.getByRole("region", { name: "Agent 列表" }),
    next = list.getByRole("button", { name: "下一页" });
  const row = list.getByRole("link", { name: /离线巡检 22/ });
  await list.getByText("第 1/2 页 · 25 项").waitFor();
  assert.equal(await row.count(), 0);
  await next.click();
  await list.getByText("第 2/2 页 · 25 项").waitFor();
  await row.click();
  await page.getByRole("link", { name: "资源采样", exact: true }).click();
  await page.reload();
  await page.getByRole("region", { name: "Agent 进程树" }).waitFor();
  await page.getByRole("link", { name: "返回 Agent 目录" }).click();
  await list.getByText("第 2/2 页 · 25 项").waitFor();
  const search = list.getByRole("searchbox");
  await search.fill("REGRESSION-22");
  await list.getByText("第 1/1 页 · 1 项").waitFor();
  await row.waitFor();
  await list.getByRole("link", { name: "执行中", exact: true }).click();
  await list.getByText("没有匹配的 Agent").waitFor();
  await list.getByRole("link", { name: "已停止", exact: true }).click();
  await row.waitFor();
  await row.click();
  await page.reload();
  await page.getByRole("link", { name: "返回 Agent 目录" }).click();
  assert.equal(await search.inputValue(), "REGRESSION-22");
  await list.getByRole("link", { name: "全部", exact: true }).click();
  await search.fill("worker-east");
  await list.getByRole("link", { name: /代码审阅/ }).waitFor();
  assert.ok(queries.every((params) => Number(params.get("limit")) === 20));
  assert.ok(queries.some((params) => params.get("offset") === "20"));
  assert.ok(queries.some((params) => params.get("q") === "REGRESSION-22" && params.get("status") === "busy" && params.get("offset") === "0"));
});

test("an older paged Fleet cannot silently present an unfiltered response as a status filter", async (t) => {
  const page = await openDeck(t, "fleet/agents?status=failed", async (p) => {
    await p.route("**/api/fleet/api/agents?*", async (route) => {
      const url = new URL(route.request().url());
      url.searchParams.delete("status");
      await route.fulfill({ response: await route.fetch({ url: url.toString() }) });
    });
  });
  await page
    .getByRole("alert")
    .getByText(/does not support exact status filters/)
    .waitFor();
  const list = page.getByRole("region", { name: "Agent list" });
  assert.equal(await list.getByRole("link", { name: /代码审阅/ }).count(), 0);
  await list.getByRole("link", { name: "All", exact: true }).click();
  await list.getByRole("link", { name: /代码审阅/ }).waitFor();
});
