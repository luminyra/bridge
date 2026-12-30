import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

test("a plugin's sign-in returns to Deck, which finishes it as the signed-in user", async (t) => {
  let returnUrl = "", refuse = false;
  const completed: unknown[] = [];
  const page = await openDeck(t, "berth/installs", async (p) => {
    await p.route("**/api/berth/v1/installs", async (r) => {
      const response = await r.fetch(), json = await response.json();
      if (r.request().method() === "GET") json.installs[0].auth = completed.length ? "AUTH_STATE_SIGNED_IN" : "AUTH_STATE_REQUIRED";
      return r.fulfill({ response, json });
    });
    await p.route("**/installs/install-notebook:authorize", (r) => {
      returnUrl = r.request().postDataJSON().returnUrl;
      return r.fulfill({ json: { authorizationUrl: "https://login.example.com/authorize" } });
    });
    await p.route("https://login.example.com/**", (r) => {
      const back = new URL(returnUrl);
      back.search = "?berth_auth=confirm&berth_install=install-notebook&berth_ticket=state.code";
      return r.fulfill({ status: 302, headers: { Location: back.href } });
    });
    await p.route("**/installs/install-notebook:completeAuthorization", (r) => {
      completed.push(r.request().postDataJSON());
      if (refuse) return r.fulfill({ status: 400, json: { error: { message: "You did not start this sign-in, so nothing was connected." } } });
      return r.fulfill({ json: {} });
    });
  });
  const signIn = async () => {
    await page.getByRole("button", { name: "Manage", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "OAuth" }).click();
  };
  await signIn();
  await page.getByRole("status").filter({ hasText: "Connected" }).waitFor();
  assert.deepEqual(completed, [{ ticket: "state.code" }]);
  assert.match(page.url(), /\/#\/berth\/installs$/);
  await page.reload();
  await page.getByRole("button", { name: "Manage", exact: true }).waitFor();
  assert.equal(completed.length, 1, "a reload finishes nothing again");
  // A ticket of a sign-in that somebody else started.
  refuse = true;
  await signIn();
  await page.getByRole("alert").filter({ hasText: "You did not start this sign-in" }).waitFor();
});
