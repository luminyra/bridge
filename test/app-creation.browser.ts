import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("shared accounts are one choice per pool and an icon retry never recreates the app", async (t) => {
  let creates = 0, icons = 0;
  let anchor: string | undefined;
  const page = await openDeck(t, "apps", async (p) => {
    p.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname === "/api/ward/v1/apps") { creates++; anchor = r.postDataJSON().shareUsersWith; }
    });
    await p.route("**/api/ward/v1/apps/*:setIcon", (r) => ++icons === 1 ? r.fulfill({ status: 503, json: { detail: "Icon unavailable" } }) : r.continue());
  }, "zh-CN");
  await page.getByRole("button", { name: "新建应用" }).click();
  const form = page.getByRole("dialog");
  const save = form.getByRole("button", { name: "创建", exact: true });
  await form.getByLabel("名称", { exact: true }).fill("测试书架");
  assert.equal(await form.getByRole("radio", { name: "使用独立账号" }).isChecked(), true);
  await form.getByRole("radio", { name: "与已有应用共用账号" }).check();
  await save.click();
  await form.getByRole("alert").waitFor();
  assert.equal(creates, 0);
  await form.getByRole("combobox", { name: "选择账号组" }).click();
  await page.getByRole("option", { name: /山隅书店、Fieldnotes/ }).waitFor();
  assert.equal(await page.getByRole("option").count(), 3);
  assert.equal(await page.getByRole("option", { name: /Coffer/ }).count(), 0);
  await page.keyboard.press("Escape");
  await form.getByRole("checkbox", { name: "包含其他应用分类的账号组" }).check();
  await form.getByRole("combobox", { name: "选择账号组" }).click();
  await page.getByRole("option", { name: /Coffer/ }).waitFor();
  assert.equal(await page.getByRole("option").count(), 5);
  await page.getByRole("option", { name: /山隅书店、Fieldnotes/ }).click();
  const input = form.locator('input[type="file"]');
  await input.setInputFiles({ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("text") });
  await form.getByText("请选择 PNG、JPEG 或 WebP 图片。").waitFor();
  await save.click();
  assert.equal(creates, 0);
  const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 160; c.getContext("2d")!.fillRect(0, 0, 160, 160); return c.toDataURL().split(",")[1]; });
  await input.setInputFiles({ name: "shelf.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await form.locator('img[src^="data:"]').waitFor();
  await save.click();
  await page.getByText("Icon unavailable").waitFor();
  await page.getByRole("button", { name: "重试", exact: true }).click();
  await page.getByRole("button", { name: "已完成", exact: true }).click();
  const trigger = page.getByRole("button", { name: /当前应用：测试书架/ });
  await trigger.locator('[data-icon="shown"]').waitFor();
  await page.reload();
  await trigger.locator('[data-icon="shown"]').waitFor();
  await trigger.click();
  await page.getByRole("option", { name: "测试书架" }).locator('[data-icon="shown"]').waitFor();
  assert.deepEqual([creates, icons, anchor], [1, 2, shop]);
});

test("Ward can switch back to independent accounts and the host reads its uploaded icon", async (t) => {
  let share: string | undefined;
  const page = await openDeck(t, "ward/apps", async (p) => {
    p.on("request", (r) => { if (r.method() === "POST" && new URL(r.url()).pathname === "/api/ward/v1/apps") share = r.postDataJSON().shareUsersWith; });
  });
  await page.getByRole("button", { name: "Create app" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Name", { exact: true }).fill("New independent app");
  await form.getByRole("radio", { name: "Share accounts with existing apps" }).check();
  await form.getByRole("combobox", { name: "Choose an account group" }).click();
  await page.getByRole("option", { name: /山隅书店, Fieldnotes/ }).click();
  await form.getByRole("radio", { name: "Use separate accounts" }).check();
  const icon = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 128; return c.toDataURL().split(",")[1]; });
  await form.locator('input[type=file]').setInputFiles({ name: "app.png", mimeType: "image/png", buffer: Buffer.from(icon, "base64") });
  await form.locator('img[src^="data:"]').waitFor();
  await form.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("heading", { name: "Sign-in", exact: true }).waitFor();
  assert.equal(share, "");
  const trigger = page.getByRole("button", { name: "App: New independent app. Pick another" });
  await trigger.locator('[data-icon="shown"]').waitFor();
  await page.getByRole("navigation", { name: "Identity & access pages" }).getByRole("link", { name: "Settings", exact: true }).click();
  const box = page.getByRole("group", { name: "App icon" });
  await box.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await trigger.locator('img').waitFor({ state: "detached" });
});
