import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

test("Till waits for the operator to confirm the refund amount in Deck", async (t) => {
  const id = "pay_01kd4x7m0001q8r2v5w9z3";
  const page = await openDeck(t, "till/payments/" + id);
  const sent: unknown[] = [];
  await page.route("**/api/till/v1/payments/" + id + "/refunds", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await page.getByRole("button", { name: "Refund", exact: true }).click();
  const dialog = page.locator("[role=dialog][data-nested]");
  await dialog.getByLabel("Reason").fill("A test");
  await dialog.getByRole("button", { name: "Continue" }).click();
  const confirm = dialog.getByRole("button", { name: "Refund 36.90 USD" });
  await confirm.waitFor();
  assert.deepEqual(sent, []);
  await confirm.click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(sent.length, 1);
  assert.partialDeepStrictEqual(sent[0], { reason: "A test", amount: 3690 });
});

test("Coffer cannot approve changed content without reading it again in Deck", async (t) => {
  const id = "01a2a202-8db2-72e1-b280-002527dff671";
  const page = await openDeck(t, "coffer/approvals/" + id);
  const sent: unknown[] = [];
  await page.route("**/api/coffer/v1/approvals/" + id + "/approve", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fallback();
  });
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  await approve.click();
  const digest = "f".repeat(64);
  await page.route("**/api/coffer/v1/invocations/" + id, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.approval.digest = digest;
    json.params.body = "Changed while reviewing";
    await route.fulfill({ response, json });
  });
  const changed = "The content has changed";
  await page.getByText(changed, { exact: true }).first().waitFor({ state: "attached" });
  const dialog = page.getByRole("alertdialog");
  const confirm = dialog.getByRole("button", { name: "Approve" });
  await confirm.click();
  await dialog.getByText(changed).waitFor();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(sent, []);
  assert.ok(await approve.isDisabled());
  await page.getByText("Changed while reviewing").waitFor();
  await page.getByRole("button", { name: "I have read it again" }).click();
  await approve.click();
  await confirm.click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(sent, [{ digest }]);
});

for (const gateway of ["", "https://models.example.com/relay"]) {
  test("Weir client commands " + (gateway ? "use the configured public base" : "keep real keys out of examples"), async (t) => {
    const page = await openDeck(t, "weir/me", async (p) => {
      if (gateway) await p.route("**/config.json", async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.services.weir.public_url = gateway;
        await route.fulfill({ response, json });
      });
    });
    await page.route("**/api/weir/weir/v1/me/keys", (route) => route.request().method() === "POST" ? route.fulfill({ json: { key: "sk-look" } }) : route.fallback());
    await page.getByRole("button", { name: "Create key" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("laptop");
    await dialog.getByRole("button", { name: "Create" }).click();
    await dialog.getByText("sk-look", { exact: true }).waitFor();
    const command = dialog.locator("pre");
    assert.ok((await command.innerText()).includes("ANTHROPIC_BASE_URL=" + (gateway || "https://weir.example.com")));
    assert.equal((await command.innerText()).includes("sk-look"), !!gateway);
    assert.equal(await command.locator("..").getByRole("button").count(), gateway ? 1 : 0);
    if (gateway) {
      await page.goto(page.url().split("#")[0] + "#/weir/mcp");
      await page.getByText(gateway + "/mcp", { exact: true }).waitFor();
    }
  });
}
