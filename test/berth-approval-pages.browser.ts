import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const target = "machine_00000000-0000-4000-8000-000000000101";
test("approval history pages and caller/state filters run inside the selected visibility scope", async (t) => {
  const reads: URL[] = [];
  const page = await openDeck(t, "berth/approvals", async p => {
    p.on("request", r => { const url = new URL(r.url()); if (r.method() === "GET" && url.pathname.endsWith("/approvals")) reads.push(url); });
  });
  const main = page.getByRole("main");
  const button = (name: string) => main.getByRole("button", { name, exact: true });
  const heading = (tool: string) => main.getByRole("heading", { name: "notebook · " + tool, exact: true });
  await heading("publish").waitFor();
  await button("My history").click();
  await button("Next").click();
  await heading("read-101").waitFor();
  await main.getByText("Page 2", { exact: true }).waitFor();
  assert.ok(reads.some(u => u.searchParams.get("all") === "true" && u.searchParams.get("cursor")));
  assert.equal(await heading("team-only").count(), 0);
  await button("Previous").click();
  await heading("publish").waitFor();
  await button("Next").click();
  await heading("read-101").waitFor();
  await main.getByRole("textbox", { name: "Caller ID" }).fill(target);
  await button("Filter").click();
  await button("Next").waitFor({ state: "hidden" });
  await heading("read-101").waitFor();
  assert.ok(reads.some(u => u.searchParams.get("callerId") === target && !u.searchParams.get("cursor") && u.searchParams.get("all") === "true"));
  await button("Application").click();
  await heading("team-only").waitFor();
  await main.getByRole("combobox", { name: "Approval state" }).click();
  await page.getByRole("option", { name: "Denied", exact: true }).click();
  await main.getByText("No records", { exact: true }).waitFor();
  assert.ok(reads.some(u => u.pathname.endsWith("/console/app/approvals") && u.searchParams.get("state") === "APPROVAL_STATE_DENIED" && u.searchParams.get("callerId") === target && !u.searchParams.get("cursor")));
  await button("Clear filter").click();
  await button("Pending").click();
  await heading("publish").waitFor();
  assert.equal(await main.getByRole("textbox", { name: "Caller ID" }).inputValue(), "");
});

test("an older approval service never claims a truncated batch has no match", async (t) => {
  const page = await openDeck(t, "berth/approvals?scope=history&machine=" + target, async p => {
    await p.route("**/api/berth/v1/approvals?**", r => {
      const params = new URL(r.request().url()).searchParams;
      if (params.has("callerId")) return r.fulfill({ status: 400, json: { message: "Unknown parameter" } });
      return r.fulfill({ json: { approvals: Array.from({ length: 100 }, (_, i) => ({ id: String(i), callerId: "other", state: "APPROVAL_STATE_DONE" })) } });
    });
  });
  const main = page.getByRole("main");
  await main.getByText(/Older matches may be missing/).waitFor();
  assert.equal(await main.getByText("No records", { exact: true }).count(), 0);
  assert.equal(await main.getByRole("button", { name: "Next" }).count(), 0);
});
