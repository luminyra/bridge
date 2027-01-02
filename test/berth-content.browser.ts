import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";
import { openDeck } from "./integration.ts";

// The next change that a page sends to Berth's console.
const sent = (page: Page) => page.waitForRequest((r) => r.url().includes("/api/berth/v1/console/app/") && r.method() !== "GET");
const confirm = (page: Page, name: string) => page.getByRole("alertdialog").getByRole("button", { name, exact: true }).click();

test("Berth compares a submission and binds its approval to what was shown", async (t) => {
  const page = await openDeck(t, "berth/submissions");
  await page.getByRole("button", { name: "View c-meetingminutes 1.1.0" }).click();
  const main = page.getByRole("main");
  await main.getByText("This version has 1 script", { exact: true }).waitFor();
  await main.getByText("1 added · 2 changed · 1 removed · 0 unchanged").waitFor();
  await main.getByRole("group", { name: "Changes · references/terms.md" }).getByText("- 术语 20（新译名）").waitFor();
  await main.getByRole("group", { name: "scripts/count.py" }).getByText("import json").waitFor();
  await main.getByText("docs.example.com", { exact: true }).waitFor();
  await main.getByRole("textbox", { name: /Review note/ }).fill("Looks fine");
  const digest = await main.getByRole("region", { name: "Review" }).locator("code").innerText();
  await main.getByRole("button", { name: "Approve version" }).click();
  await page.getByRole("alertdialog").getByText(/Have you read each of them/).waitFor();
  const [request] = await Promise.all([sent(page), confirm(page, "Approve with scripts")]);
  assert.ok(new URL(request.url()).pathname.endsWith("/app/submissions/c-meetingminutes/versions/1.1.0:review"));
  assert.deepEqual(request.postDataJSON(), { review: "REVIEW_APPROVED", note: "Looks fine", digest, expectedReview: "REVIEW_PENDING" });
  await main.getByText("Approved", { exact: true }).first().waitFor();
});

test("Berth does not let a version be approved while a file cannot be read", async (t) => {
  let fail = true;
  const page = await openDeck(t, "berth/submissions?plugin=c-recipes&version=1.0.0", async (p) => {
    await p.route("**/versions/1.0.0/file?**", (route) => (fail ? route.fulfill({ status: 503, json: { message: "Storage is away" } }) : route.continue()));
  });
  await page.getByText("Storage is away").waitFor();
  const approve = page.getByRole("button", { name: "Approve version" });
  assert.ok(await approve.isDisabled());
  fail = false;
  await page.getByRole("button", { name: "Read the files again" }).click();
  await page.getByRole("group", { name: "SKILL.md" }).waitFor();
  assert.ok(await approve.isEnabled());
});

test("Berth points out hidden characters, keeps markup as text and needs a note to reject", async (t) => {
  const page = await openDeck(t, "berth/submissions?plugin=c-recipes&version=1.0.0");
  const main = page.getByRole("main");
  await main.getByText("1 file has characters that do not show", { exact: true }).waitFor();
  await main.getByRole("group", { name: "SKILL.md" }).getByText("<img src=x onerror=alert(1)>").waitFor();
  await main.getByText("U+200D", { exact: true }).waitFor();
  assert.equal(await main.locator("img").count(), 0);
  const reject = main.getByRole("button", { name: "Reject", exact: true });
  assert.ok(await reject.isDisabled());
  await main.getByRole("textbox", { name: /Review note/ }).fill("Remove the hidden character.");
  const [request] = await Promise.all([sent(page), reject.click()]);
  assert.equal(request.postDataJSON().review, "REVIEW_REJECTED");
  await main.getByText("Rejected", { exact: true }).first().waitFor();
});

test("Berth asks before verifying a publisher and suspending a publisher or plugin", async (t) => {
  const page = await openDeck(t, "berth/publishers");
  const of = (name: string) => page.locator("main section").filter({ has: page.getByRole("heading", { name }) });
  const mori = of("森的笔记");
  await mori.getByRole("button", { name: "Verify" }).click();
  const [verify] = await Promise.all([sent(page), confirm(page, "Verify")]);
  assert.deepEqual([verify.method(), verify.postDataJSON()], ["PATCH", { verified: true, expectedName: "森的笔记" }]);
  await mori.getByText("Verified", { exact: true }).waitFor();
  assert.ok(await mori.getByRole("button", { name: "Suspend" }).isDisabled());
  await mori.getByRole("textbox", { name: "Reason for suspending" }).fill("Spam");
  await mori.getByRole("button", { name: "Suspend" }).click();
  const [suspend] = await Promise.all([sent(page), confirm(page, "Suspend")]);
  assert.deepEqual(suspend.postDataJSON(), { suspended: true, reason: "Spam" });
  await mori.getByText("Suspended", { exact: true }).waitFor();
  assert.equal(await of("示例官方").getByRole("button").count(), 0);

  await page.getByRole("link", { name: "Listed" }).click();
  const travel = of("行前清单");
  await travel.getByRole("textbox", { name: "Reason for restoring" }).fill("Fixed");
  const [restore] = await Promise.all([sent(page), travel.getByRole("button", { name: "Restore" }).click()]);
  assert.deepEqual(restore.postDataJSON(), { suspended: false, reason: "Fixed" });
});

test("Berth resolves reports and saves the market's settings whole", async (t) => {
  const page = await openDeck(t, "berth/reports");
  await page.getByRole("textbox", { name: "Resolution note" }).fill("Asked the publisher");
  const [resolve] = await Promise.all([sent(page), page.getByRole("button", { name: "Resolve", exact: true }).click()]);
  assert.deepEqual(resolve.postDataJSON(), { note: "Asked the publisher" });
  await page.getByRole("link", { name: "Market settings" }).click();
  await page.getByLabel("Largest package (MiB)").fill("1.5");
  await page.getByLabel("Plugins per publisher").fill("");
  await page.getByLabel(/Reserved words/).fill("官方\n\nAHA ");
  const [save] = await Promise.all([sent(page), page.getByRole("button", { name: "Save settings" }).click()]);
  assert.equal(save.method(), "PUT");
  assert.deepEqual(save.postDataJSON(), { submissionsOpen: true, maxPackageBytes: 1.5 * 1024 ** 2, maxPluginsPerPublisher: 0, maxPendingPerPublisher: 5, reservedWords: ["官方", "AHA"], scriptModules: ["openpyxl"], revision: "1" });
  await page.getByText("Saved", { exact: true }).waitFor();
});

test("Berth does not let an old page undo the market's settings", async (t) => {
  const page = await openDeck(t, "berth/market", async (p) => {
    await p.route("**/console/app/market", async (route) => {
      // Another admin closes submissions just before.
      if (route.request().method() === "PUT")
        await route.fetch({ postData: JSON.stringify({ ...route.request().postDataJSON(), submissionsOpen: false, reservedWords: [] }) });
      await route.continue();
    });
  });
  const open = page.getByRole("checkbox", { name: "Take submissions from users" });
  await open.waitFor();
  assert.ok(await open.isChecked());
  await page.getByLabel(/Reserved words/).fill("AHA");
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByText(/Not saved: someone else/).waitFor();
  assert.equal(await open.isChecked(), false);
  assert.equal(await page.getByLabel(/Reserved words/).inputValue(), "");
});

test("Berth does not let a version be approved whose icon cannot be shown", async (t) => {
  const page = await openDeck(t, "berth/submissions?plugin=c-recipes&version=1.0.0", async (p) => {
    await p.route("**/versions/1.0.0", async (route) => {
      const response = await route.fetch(), body = await response.json();
      body.plugin.icon = "data:image/png;base64,iVBO\nRw0KGgo=";
      body.version.review = "REVIEW_PENDING"; // whatever became of it above
      await route.fulfill({ response, json: body });
    });
  });
  await page.getByText("The icon cannot be shown, so this version cannot be approved").waitFor();
  await page.getByRole("group", { name: "SKILL.md" }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Approve version" }).isDisabled());
});

test("Berth uploads an official package, shows what is wrong and leads to its review", async (t) => {
  const page = await openDeck(t, "berth/official");
  await page.getByLabel("Plugin ID").fill("o-translator");
  await page.getByLabel("Version").fill("1.0.0");
  await page.getByLabel("Name", { exact: true }).fill("官方翻译");
  await page.getByLabel("Summary").fill("Translate");
  const archive = page.locator('input[name="archive"]');
  const submit = page.getByRole("button", { name: "Submit for review" });
  await archive.setInputFiles({ name: "p.zip", mimeType: "application/zip", buffer: Buffer.alloc(4 * 1024 ** 2 + 1) });
  await submit.click();
  await page.getByText(/Package too large/).waitFor();
  await archive.setInputFiles({ name: "p.zip", mimeType: "application/zip", buffer: Buffer.from("zip") });
  const [request] = await Promise.all([sent(page), submit.click()]);
  assert.equal(Buffer.from(request.postDataJSON().archive, "base64").toString(), "zip");
  await page.getByText("Name reserved or taken").waitFor();
  assert.equal(await page.getByLabel("Plugin ID").inputValue(), "o-translator");
  await page.getByLabel("Name", { exact: true }).fill("翻译");
  await submit.click();
  await page.getByRole("button", { name: "Review it o-translator 1.0.0" }).click();
  await page.getByRole("heading", { name: "翻译" }).waitFor();
});

test("An operator of Deck's own app gets the pages of the market, and none of its users'", async (t) => {
  const asked: string[] = [];
  const page = await openDeck(t, "berth", async (p) => {
    await p.route("**/api/berth/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/berth\/v1\//, "");
      asked.push(path);
      if (path === "console/me") return route.fulfill({ json: { userId: "operator", appId: "shop", consoleApp: "deck", admin: true, operator: false } });
      return path.startsWith("console/") ? route.continue() : route.fulfill({ status: 401, json: {} });
    });
  });
  const main = page.getByRole("main");
  await main.getByRole("heading", { name: "Submissions", level: 1 }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Installed", exact: true }).count(), 0);
  await page.getByRole("link", { name: "Approvals", exact: true }).click();
  await main.getByRole("button", { name: "Application", exact: true }).waitFor();
  assert.equal(await main.getByRole("button", { name: "Pending", exact: true }).count(), 0);
  assert.deepEqual(asked.filter((path) => !path.startsWith("console/")), []);
});
