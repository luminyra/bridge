import { test } from "node:test";
import type { Page } from "playwright";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const reader = "01a2a202-8db2-72e1-b280-002527dc3780";

// without answers the first reads of lark's apps as if it did not serve one.
async function without(page: Page, app: string, gone: () => boolean) {
  await page.route("**/api/lark/v1/admin/apps", async (route) => {
    if (route.request().method() !== "GET" || !gone()) return route.continue();
    const answer = await (await route.fetch()).json();
    await route.fulfill({ json: { ...answer, apps: answer.apps.filter((a: { appId: string }) => a.appId !== app) } });
  });
}

test("what chat knows of a person shows once their app is set up, without a reload", async (t) => {
  let reads = 0;
  const page = await openDeck(t, `people/${shop}/${reader}`, (page) => without(page, shop, () => reads++ === 0));
  await page.locator("[data-slot=record]").getByText("Direct conversations", { exact: true }).waitFor();
});

test("an app that was deleted can be set up again, without a reload", async (t) => {
  let gone = false;
  const page = await openDeck(t, `lark/apps/${shop}/settings`, async (page) => {
    await without(page, shop, () => gone);
    await page.route(`**/api/lark/v1/admin/apps/${shop}`, async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      gone = true;
      await route.fulfill({ json: {} });
    });
  });
  page.setDefaultTimeout(8000);
  await page.getByRole("button", { name: "Delete app" }).click();
  await page.getByRole("dialog").getByLabel("Type the app ID").fill(shop);
  await page.getByRole("dialog").getByRole("button", { name: "Delete app" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.goto(page.url().replace(/#.*/, "#/lark"));
  await page.getByRole("main").getByRole("button", { name: "Set up app", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "App ID", exact: true }).click();
  await page.getByRole("combobox", { name: "Search by app name or ID" }).fill(shop);
  await page.getByRole("option", { name: /山隅书店/ }).waitFor();
});
