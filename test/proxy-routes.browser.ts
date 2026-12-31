import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

// openDeck fails a test whose page calls what deploy/<service>.routes refuses.
test("Atoll lists, creates and revokes the port previews of a lease", async (t) => {
  const page = await openDeck(t, "atoll");
  const lease = page.getByRole("region", { name: "My leases" }).getByRole("listitem").filter({ hasText: "python" }).first();
  await lease.getByRole("button", { name: "View", exact: true }).click();
  await lease.getByText("No preview links yet.").waitFor();
  await lease.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Port", { exact: true }).fill("3000");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await lease.getByRole("link", { name: /preview\.example\.com/ }).waitFor();
  await lease.getByText("Port 3000").waitFor();
  await lease.getByRole("button", { name: "Revoke", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke", exact: true }).click();
  await lease.getByText("No preview links yet.").waitFor();
});

test("Berth shows its hosted runtime and reaps the idle cells", async (t) => {
  const page = await openDeck(t, "berth/hosted");
  const reap = page.getByRole("button", { name: "Reap idle cells" });
  await reap.click();
  const answer = page.waitForResponse((response) => response.url().endsWith("/api/berth/v1/console/hosted:reap"));
  await page.getByRole("alertdialog").getByRole("button", { name: "Reap", exact: true }).click();
  assert.deepEqual(await (await answer).json(), { local_cells: 2, shared_cells: 0 });
  await page.getByText("Reaped 2 idle cells").waitFor();
});
