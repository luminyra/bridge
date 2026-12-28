import assert from "node:assert/strict";
import { test } from "node:test";

import { openDeck } from "./integration.ts";

const app = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("a calendar uses the console's month and year menus and keeps the time down to the second", async (t) => {
  const page = await openDeck(t, "beacon/funnel", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), app);
  });
  const main = page.getByRole("main");
  const from = main.getByRole("button", { name: "From", exact: true });
  const clock = main.getByRole("textbox", { name: "From, Time" });
  const form = main.locator("form");
  await from.click();
  const calendar = page.locator('[data-slot="calendar"]');
  const [month, year] = await calendar.getByRole("combobox").all();
  assert.equal(await calendar.locator("select:visible").count(), 0);
  await year.click();
  await page.getByRole("option", { name: "2027", exact: true }).click();
  await month.click();
  await page.getByRole("option", { name: "Jan", exact: true }).click();
  await year.focus();
  await page.keyboard.press("Enter");
  // A closing month list can share the DOM with the opening year list during
  // its exit animation. Follow the active trigger to its own popup.
  const popup = await year.getAttribute("aria-controls");
  assert.ok(popup);
  await page.locator('[id="' + popup + '"]').getByRole("option", { name: "2027", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await calendar.getByRole("grid").waitFor();
  await calendar.locator('button[data-day="1/12/2027"]').click();
  await clock.fill("09:27:36");
  await clock.blur();
  assert.equal(await form.evaluate((f) => new FormData(f as HTMLFormElement).get("start")), "2027-01-12T09:27:36");
  await clock.fill("25:61:99");
  await clock.blur();
  assert.equal(await form.evaluate((f) => (f as HTMLFormElement).checkValidity()), false);
  await main.getByText("Enter a valid time.").waitFor();
  await clock.fill("10:29");
  await clock.blur();
  assert.equal(await form.evaluate((f) => new FormData(f as HTMLFormElement).get("start")), "2027-01-12T10:29:00");
  assert.equal(await form.evaluate((f) => (f as HTMLFormElement).checkValidity()), true);
});
