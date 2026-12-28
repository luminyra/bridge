import assert from "node:assert/strict";
import { test } from "node:test";
import { accountGroups, accountSource } from "../src/lib/account-groups.ts";

const publicShop = { appId: "public-shop", poolId: "shared" }, staffShop = { appId: "staff-shop", poolId: "shared" };
const ops = { appId: "ops", poolId: "operators" }, missing = { appId: "unknown", poolId: "" };
const apps = [staffShop, publicShop, ops, missing];

test("a category limits available account groups and preserves all members and the pool used at creation", () => {
  const groups = accountGroups(apps, [publicShop]);
  assert.deepEqual(groups, [
    { value: "shared", visible: true, members: [staffShop, publicShop] },
    { value: "operators", visible: false, members: [ops] },
  ]);
  assert.equal(accountSource(apps, "shared"), staffShop.appId);
  assert.equal(accountSource(apps, "operators"), ops.appId);
  assert.equal(accountSource(apps, ""), "");
  assert.equal(accountSource(apps, "missing"), undefined);
});

test("an empty category hides all groups by default and an unfiltered form offers every group", () => {
  assert.ok(accountGroups(apps, []).every((group) => !group.visible));
  assert.ok(accountGroups(apps).every((group) => group.visible));
});
