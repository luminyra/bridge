import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const app = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

for (const [route, field, choice] of [
  [`till/subscriptions?app=${app}`, "状态", "试用中"],
  [`bell/apps/${app}/notifications`, "渠道", "邮件"],
  [`crate/files?app=${app}`, "内容", "图片"],
  [`lark/apps/${app}/reports`, "类型", "骚扰"],
] as const) {
  test(`${route} keeps the option icon and label after selection`, async (t) => {
    const page = await openDeck(t, route, undefined, "zh-CN");
    const trigger = page.getByRole("main").getByRole("combobox", { name: field, exact: true });
    await trigger.click({ timeout: 5000 });
    const option = page.getByRole("option", { name: choice, exact: true });
    const icon = await option.locator("svg").first().getAttribute("class", { timeout: 3000 });
    await option.click();
    await trigger.getByText(choice, { exact: true }).waitFor({ timeout: 3000 });
    assert.equal(await trigger.locator("svg").first().getAttribute("class"), icon);
    await option.waitFor({ state: "detached" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.documentElement.scrollWidth === 390, undefined, { timeout: 3000 });
  });
}

test("notification template keeps its icon in the searchable input", async (t) => {
  const page = await openDeck(t, `bell/apps/${app}/notifications`, undefined, "zh-CN");
  const input = page.getByRole("combobox", { name: "模板", exact: true });
  await input.click({ timeout: 5000 });
  const option = page.getByRole("option").first();
  const template = await option.innerText({ timeout: 3000 });
  await option.click();
  await page.waitForFunction((value) => document.querySelector<HTMLInputElement>("#template")?.value === value, template, { timeout: 3000 });
  await page.locator('[data-slot="input-group"]:has(#template) [data-align="inline-start"] svg').waitFor({ timeout: 3000 });
});

test("a new Quay route shows the empty cluster hint and keeps its icon after selection", async (t) => {
  const page = await openDeck(t, "quay/routes/~new", undefined, "zh-CN");
  const trigger = page.getByRole("dialog").getByRole("combobox", { name: "集群", exact: true });
  const value = trigger.locator('[data-slot="select-value"]');
  await value.getByText("选择集群", { exact: true }).waitFor({ timeout: 5000 });
  const icon = await value.locator("svg").getAttribute("class");
  await trigger.click();
  const option = page.getByRole("option").first();
  const cluster = await option.innerText();
  assert.equal(await option.locator("svg").first().getAttribute("class"), icon);
  await option.click();
  await value.getByText(cluster, { exact: true }).waitFor({ timeout: 3000 });
  assert.equal(await value.locator("svg").getAttribute("class"), icon);
});

test("Mast flag types have labeled icons and wrap on a narrow screen", async (t) => {
  const page = await openDeck(t, `mast/${app}/prod/flags/~new`, undefined, "zh-CN");
  await page.setViewportSize({ width: 390, height: 844 });
  const group = page.getByRole("dialog").getByRole("radiogroup");
  const decimal = group.getByRole("radio", { name: "小数" });
  await decimal.click({ timeout: 5000 });
  assert.equal(await decimal.getAttribute("aria-checked"), "true");
  assert.equal(await group.getByRole("radio").locator("svg").count(), 5);
  assert.ok(await group.evaluate((element) => element.scrollWidth <= element.clientWidth));
});
