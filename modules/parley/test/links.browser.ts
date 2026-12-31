import assert from "node:assert/strict";
import test from "node:test";

import { openDeck } from "../../../test/integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
const buyer = "01a2a202-8db2-72e1-b280-002527dc3780";
const other = "01a2a202-8db2-72e1-b280-002527dc56af";

test("a link that somebody else made first is said to be a conflict", async (t) => {
  let linked = "";
  const page = await openDeck(t, "parley", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
    await p.route("**/api/parley/v1/admin/sessions/*/people?*", (r) => r.fulfill({ json: { people: [{ identity: "owner-0001", owner: true, userId: linked }], canLink: true, more: false } }));
    await p.route("**/api/parley/v1/admin/sessions/*/user-links?*", (r) => {
      linked = other;
      return r.fulfill({ status: 409, json: {} });
    });
  });
  await page.getByRole("button", { name: "Editorial review", exact: true }).click();
  const people = page.getByRole("region", { name: "Linked users" });
  await people.getByRole("button", { name: "Link user", exact: true }).click();
  await people.getByRole("textbox").fill(buyer);
  await people.getByRole("button", { name: "Find user" }).click();
  await people.getByRole("button", { name: "Confirm link" }).click();
  await people.getByText(other, { exact: true }).waitFor();
  await people.getByText("The link has changed.").waitFor();
  // What was asked of the old link is not asked of the new one.
  assert.equal(await people.getByRole("button", { name: /^Confirm/ }).count(), 0);
});
