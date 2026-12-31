import assert from "node:assert/strict";
import { test } from "node:test";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("Beacon operators issue, save once, inspect and revoke an invitation", async (t) => {
  const item = { id: "invite-1", batchId: "batch-1", status: "active", maxUses: 2, usedCount: 1, reservedCount: 0, createdAt: "2030-01-01T00:00:00Z" };
  let issued = false;
  const page = await openDeck(t, "beacon/invitations", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
    await p.route("**/api/beacon/v1/admin/invitations**", async (r) => {
      const url = new URL(r.request().url());
      assert.equal(url.searchParams.get("app_id"), shop);
      if (url.pathname.endsWith("/revoke")) {
        item.status = "revoked";
        return r.fulfill({ json: { ok: true } });
      }
      if (url.pathname.endsWith("/redemptions")) return r.fulfill({ json: { items: [{ userId: "buyer-1", reservationId: "r1", status: "confirmed", createdAt: item.createdAt }] } });
      if (r.request().method() === "POST") {
        assert.deepEqual(r.request().postDataJSON(), { count: 1, maxUses: 2 });
        issued = true;
        return r.fulfill({ json: { batchId: item.batchId, items: [{ ...item, code: "SAMPLE-CODE" }] } });
      }
      return r.fulfill({ json: { items: issued ? [item] : [] } });
    });
  });
  page.setDefaultTimeout(8000);
  await page.getByLabel("Uses per code").fill("2");
  await page.getByRole("button", { name: "Generate codes" }).click();
  await page.getByText("SAMPLE-CODE").waitFor();
  await page.getByRole("button", { name: "I've saved it" }).click();
  await page.getByText("SAMPLE-CODE").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Redemptions" }).click();
  await page.getByText("buyer-1").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  assert.equal(item.status, "active");
  await page.getByRole("button", { name: "Confirm revocation" }).click();
  await page.getByText("Revoked", { exact: true }).waitFor();
});

test("Beacon never offers to issue codes on a legacy server or for a denied app", async (t) => {
  for (const status of [403, 404]) {
    const page = await openDeck(t, "beacon/invitations", async (p) => {
      await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
      await p.route("**/api/beacon/v1/admin/invitations**", (r) => r.fulfill({ status, json: {} }));
    });
    await page.getByText(status === 403 ? /do not have permission/ : /Invitation codes are unavailable/).waitFor({ timeout: 8000 });
    assert.equal(await page.getByRole("button", { name: "Generate codes" }).count(), 0);
  }
});

test("Ward confirms invite-only sign-up and preserves the app's identifiers", async (t) => {
  let mode = "open";
  const page = await openDeck(t, "ward/apps/" + shop + "/sign-in", async (p) => {
    await p.route("**/api/ward/v1/apps", async (route) => {
      const body = await (await route.fetch()).json();
      const app = body.apps.find((item: { appId: string }) => item.appId === shop);
      app.admission = mode;
      return route.fulfill({ json: body });
    });
    await p.route("**/api/ward/v1/apps/" + shop + ":setSignUp", async (route) => {
      assert.deepEqual(route.request().postDataJSON(), { identifiers: ["email", "username"], admission: "invite_only" });
      mode = "invite_only";
      return route.fulfill({ json: {} });
    });
  });
  page.setDefaultTimeout(8000);
  const policy = page.getByRole("combobox", { name: "Sign-up policy" });
  await policy.click();
  await page.getByRole("option", { name: "Invite only" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // The others that share the users change along, so they are named.
  await page.getByText(/^These apps share their users, so their sign-up policy changes too: .+“Invite only”\?$/).waitFor();
  assert.equal(mode, "open");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await page.getByRole("button", { name: "Save", exact: true }).waitFor({ state: "hidden" });
  assert.equal(mode, "invite_only");
  await page.reload();
  await policy.getByText("Invite only").waitFor();
});
