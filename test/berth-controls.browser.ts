import assert from "node:assert/strict";
import { test } from "node:test";
import type { Locator, Page } from "playwright";
import { openDeck } from "./integration.ts";

// A cancelled confirmation must not write, including when it sits inside the
// install details dialog. Count only requests to Berth from this test page.
function writes(page: Page) {
  const sent: { method: string; path: string; body: unknown }[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/api/berth/") && r.method() !== "GET")
      sent.push({ method: r.method(), path, body: r.postData() ? r.postDataJSON() : null });
  });
  return sent;
}

async function cancelThenConfirm(page: Page, trigger: Locator, label: string, sent: ReturnType<typeof writes>, draft?: () => Promise<void>) {
  const count = sent.length;
  const dialog = page.getByRole("alertdialog");
  await trigger.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(sent.length, count);
  await draft?.();
  await trigger.click();
  await dialog.getByRole("button", { name: label, exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(sent.length, count + 1);
  return sent.at(-1)!;
}

test("Berth confirms adding a trusted source and removing only that source", async (t) => {
  const page = await openDeck(t, "berth/sources");
  const sent = writes(page);
  const url = "https://example.org/preview.json";
  const field = page.getByLabel("Source URL", { exact: true });
  await field.fill(url);
  await page.getByRole("checkbox", { name: "Trust source and auto-approve" }).check();
  const add = await cancelThenConfirm(page, page.getByRole("button", { name: "Add source" }), "Trust and add", sent, async () => {
    assert.equal(await field.inputValue(), url);
  });
  assert.equal(await page.getByRole("checkbox", { name: "Trust source and auto-approve" }).isChecked(), false);
  assert.deepEqual(add.body, { url, npmUrl: "", distUrl: "", trusted: true });
  const source = page.locator("main section").filter({ has: page.getByRole("heading", { name: url }) });
  const remove = await cancelThenConfirm(page, source.getByRole("button", { name: "Remove" }), "Remove", sent);
  assert.equal(remove.method, "DELETE");
  await source.waitFor({ state: "hidden" });
});

test("Berth confirms execution and policy updates with their draft", async (t) => {
  const page = await openDeck(t, "berth/approvals");
  const sent = writes(page);
  const reason = page.getByRole("textbox", { name: "Reason for denial" });
  await reason.fill("Not yet");
  const decision = await cancelThenConfirm(page, page.getByRole("button", { name: "Approve & execute" }), "Approve & execute", sent, async () => {
    assert.equal(await reason.inputValue(), "Not yet");
  });
  assert.match(decision.path, /approval-1:decide$/);
  assert.deepEqual(decision.body, { approve: true, reason: "" });
  // The operator can begin typing before the existing app policy arrives.
  let release!: () => void;
  const policyRead = new Promise<void>((resolve) => { release = resolve; });
  t.after(() => release());
  await page.route("**/api/berth/v1/console/app/plugins", async (route) => {
    await policyRead;
    await route.continue();
  }, { times: 1 });
  await page.getByRole("link", { name: "App policies" }).click();
  await page.getByRole("textbox", { name: "Plugin ID" }).fill("notebook");
  const version = page.getByRole("textbox", { name: "Pinned version" });
  await version.fill("1.2.0");
  release();
  await page.getByRole("button", { name: /notebook.*Allowed/ }).waitFor();
  assert.equal(await version.inputValue(), "1.2.0");
  const use = page.getByRole("combobox", { name: "Use in this app" });
  assert.equal(await use.innerText(), "Allowed");
  await use.click();
  await page.getByRole("option", { name: "Denied" }).click();
  const policy = await cancelThenConfirm(page, page.getByRole("button", { name: "Save app policy" }), "Save app policy", sent, async () => {
    assert.equal(await version.inputValue(), "1.2.0");
  });
  assert.equal((policy.body as { pinnedVersion: string }).pinnedVersion, "1.2.0");
  assert.equal((policy.body as { allowed: boolean }).allowed, false);
  // Without a policy, the app's default is not replaced by accident.
  await page.getByRole("textbox", { name: "Plugin ID" }).fill("observatory");
  await version.fill("2.0.1");
  const save = page.getByRole("button", { name: "Save app policy" });
  assert.equal(await use.innerText(), "App default");
  assert.ok(await save.isDisabled());
  await use.click();
  await page.getByRole("option", { name: "Allowed" }).click();
  const first = await cancelThenConfirm(page, save, "Save app policy", sent);
  assert.deepEqual(first.body, { allowed: true, pinnedVersion: "2.0.1", toolPermissions: {} });
});

test("Berth switches reviewed plugins and confirms version decisions with the review note", async (t) => {
  const page = await openDeck(t, "berth/reviews");
  const sent = writes(page);
  await page.getByRole("combobox", { name: "Select plugin" }).click();
  await page.getByRole("option", { name: /Observatory/ }).click();
  const note = page.getByRole("textbox", { name: "Review note" });
  await note.fill("Check distribution details");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await page.getByRole("alertdialog").getByText(/Installs that use it, in every app, stop working at once/).waitFor();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await page.locator("summary, button").filter({ hasText: /^Manifest JSON$/ }).first().waitFor();
  for (const [label, review] of [["Reject", "REVIEW_REJECTED"], ["Approve version", "REVIEW_APPROVED"]]) {
    const saved = await cancelThenConfirm(page, page.getByRole("button", { name: label, exact: true }), label, sent, async () => {
      assert.equal(await note.inputValue(), "Check distribution details");
    });
    assert.match(saved.path, /observatory\/versions\/2\.0\.1:review$/);
    assert.deepEqual(saved.body, { review, note: "Check distribution details" });
  }
});

test("Berth confirms credential removal and uninstall inside install details", async (t) => {
  const page = await openDeck(t, "berth/installs");
  const sent = writes(page);
  await page.getByRole("button", { name: "Manage", exact: true }).click();
  const details = page.getByRole("dialog");
  await details.getByRole("combobox", { name: "search", exact: true }).click();
  await page.getByRole("option", { name: "Deny", exact: true }).click();
  await details.getByRole("button", { name: "Save", exact: true }).waitFor();
  const token = details.getByLabel("token", { exact: true });
  await token.fill("preview-only");
  await details.getByRole("button", { name: "Save", exact: true }).click();
  const deleteToken = details.getByRole("button", { name: "Delete", exact: true });
  await deleteToken.waitFor();
  const remove = await cancelThenConfirm(page, deleteToken, "Delete", sent);
  assert.match(remove.path, /install-notebook\/credentials\/token$/);
  const options = details.locator('[name="options"]');
  await options.fill('{"mine":true}');
  const uninstall = await cancelThenConfirm(page, details.getByRole("button", { name: "Uninstall" }), "Uninstall", sent, async () => {
    assert.equal(await options.inputValue(), '{"mine":true}');
  });
  assert.equal(uninstall.method, "DELETE");
  assert.match(uninstall.path, /installs\/install-notebook$/);
  await details.waitFor({ state: "hidden" });
});

test("Berth says who decided apart from why a call was asked for, and what went wrong", async (t) => {
  const approval = { pluginId: "notebook", callerId: "m", ownerId: "o", argumentsJson: "{}", decidedBy: "aki", createTime: "2026-01-01T00:00:00Z", expireTime: "2026-01-01T01:00:00Z" };
  const page = await openDeck(t, "berth/approvals?scope=history", async (p) => {
    await p.route("**/api/berth/v1/approvals?**", (route) => route.fulfill({ json: { paginationSupported: true, approvals: [
      { ...approval, id: "a", tool: "publish", state: "APPROVAL_STATE_FAILED", reason: "m wants to run publish.", resultJson: '{"content":[{"type":"text","text":"disk full"}],"isError":true}' },
      { ...approval, id: "b", tool: "delete", state: "APPROVAL_STATE_DENIED", reason: "Too risky" },
    ] } }));
  });
  const main = page.getByRole("main");
  await main.getByText("Decided by aki · Request: m wants to run publish.").waitFor();
  await main.getByRole("group", { name: "What went wrong" }).getByText("disk full").waitFor();
  await main.getByText("Decided by aki · Reason: Too risky").waitFor();
});

test("Berth reports a registry that could not be read, and how many idle cells it reaped", async (t) => {
  const page = await openDeck(t, "berth/sources", async (p) => {
    await p.route("**/api/berth/v1/console/sources/demo:sync", (route) => route.fulfill({ json: { source: { id: "demo", syncError: "registry: connection refused" } } }));
  });
  await page.getByRole("button", { name: "Sync", exact: true }).click();
  await page.getByRole("alert").getByText("registry: connection refused").waitFor();
  assert.equal(await page.getByText("Synced").count(), 0);
  await page.getByRole("link", { name: "Hosted runtime" }).click();
  for (const cells of ["Reaped 2 idle cells", "Reaped 0 idle cells"]) {
    await page.getByRole("button", { name: "Reap idle cells" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Reap" }).click();
    await page.getByRole("status").getByText(cells).waitFor();
  }
});
