import assert from "node:assert/strict";
import test from "node:test";
import { openDeck } from "../../../test/integration.ts";

test("Fleet confirms frozen cross-page batches, cancels and previews only failed commands", async t => {
  const posts = [];
  const items = [];
  const page = await openDeck(t, "fleet/agents?q=regression-22", async p => {
    p.setDefaultTimeout(12000);
    await p.route("**/api/fleet/api/info", r => r.fulfill({ json: { root: "/", models: ["anthropic/test"], batches: true } }));
    await p.route("**/api/fleet/api/batches**", async r => {
      const request = r.request(), url = new URL(request.url());
      const path = url.pathname.split("/batches")[1];
      if (request.method() === "GET") {
        if (!path) return r.fulfill({ json: { items } });
        const offset = Number(url.searchParams.get("offset"));
        return r.fulfill({ json: { batch: items[0], failures: [{ agentId: "probe-" + offset, code: "no_worker" }] } });
      }
      const body = request.postDataJSON();
      posts.push([path, body]);
      if (path === "/preview") return r.fulfill({ json: { action: "start", total: body.retryOf ? 21 : 123, token: body.retryOf ? "retry" : "frozen" } });
      if (path === "/first/cancel") {
        Object.assign(items[0], { status: "canceled", running: 0 });
        return r.fulfill({ status: 202, json: {} });
      }
      items.unshift({ id: "first", action: "start", createdAt: new Date().toISOString(), status: "running", total: 123, succeeded: 30, failed: 21, running: 2 });
      return r.fulfill({ status: 202, json: items[0] });
    });
  }, "zh-CN");
  const click = name => page.getByRole("button", { name, exact: true }).click();
  await click("批量启动");
  await click("预览跨页全部匹配项");
  await page.getByText("跨页全部匹配项 · 可操作 123").waitFor();
  assert.deepEqual(posts, [["/preview", { action: "start", all: true, q: "regression-22", status: "" }]]);
  await click("确认启动 (123)");
  await click("停止后续派发");
  await page.getByText(/已处理 51\/123 · 成功 30 · 失败 21 · 未派发 72/).waitFor();
  await click("查看失败项");
  await page.getByText(/probe-0 · 没有可用节点/).waitFor();
  await click("下一页失败项");
  await page.getByText(/probe-20 · 没有可用节点/).waitFor();
  await click("重试失败项");
  await page.getByRole("button", { name: "确认启动 (21)" }).waitFor();
  assert.ok(await page.getByRole("group", { name: "批次预览" }).evaluate(el => el === document.activeElement));
  await click("取消");
  assert.deepEqual(posts.slice(1), [["", { token: "frozen" }], ["/first/cancel", {}], ["/preview", { retryOf: "first" }]]);
});
