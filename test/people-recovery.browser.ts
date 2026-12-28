import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const lab = "01a2a202-8d65-7045-88f4-0e773daed076";

test("one slow or failing user pool preserves matches and can be retried on its own", async (t) => {
  const reads: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  t.after(() => release());
  let down = true;
  const page = await openDeck(t, "people?q=zhouyanqiu", async (page) => {
    await page.route("**/api/ward/v1/apps/*/users?*", async (route) => {
      const app = new URL(route.request().url()).pathname.split("/").at(-2)!;
      reads.push(app);
      if (app !== lab || !down) return route.continue();
      await gate;
      await route.fulfill({ status: 503, json: { status: 503 } });
    });
  });
  const main = page.getByRole("main");
  const match = main.getByRole("link", { name: /周砚秋/ });
  await match.waitFor();
  await main.getByRole("status").filter({ hasText: "Searching the remaining user pools" }).waitFor();
  release();
  const alert = main.getByRole("alert").filter({ hasText: "503" });
  await alert.waitFor();
  await match.waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(new Set(reads).size, 5, "only one app is queried per user pool");
  assert.equal(reads.filter((app) => app !== lab).length, 4);
  const beforeRetry = reads.length;
  down = false;
  await alert.getByRole("button", { name: "Retry the user pool for 内部实验台" }).click();
  await alert.waitFor({ state: "hidden" });
  await page.waitForLoadState("networkidle");
  assert.deepEqual(reads.slice(beforeRetry), [lab]);
  assert.equal(await match.count(), 1);

  down = true;
  await main.getByRole("textbox").fill("missing-person");
  await alert.waitFor();
  await match.waitFor({ state: "hidden" });
  assert.equal(await main.getByText(/No user is called/).count(), 0);
  down = false;
  await alert.getByRole("button").click();
  await main.getByText(/No user is called “missing-person”/).waitFor();
});
