import assert from "node:assert/strict";
import test from "node:test";
import { controlPlaneUnavailable, type ControlPlane } from "./control-plane.ts";

const info: { controlPlane?: ControlPlane } = {};

test("control-plane state keeps old Fleet responses compatible", () => {
  assert.equal(controlPlaneUnavailable(info), false);
  assert.equal(controlPlaneUnavailable({ ...info, controlPlane: { mode: "leader", ready: true, epoch: 2, since: "2026-12-30T00:00:00Z" } }), false);
  assert.equal(controlPlaneUnavailable({ ...info, controlPlane: { mode: "unavailable", ready: false, epoch: 2, since: "2026-12-30T00:00:00Z", reason: "lost coordinator lock" } }), true);
  assert.equal(controlPlaneUnavailable({ ...info, controlPlane: { mode: "leader", ready: false, epoch: 2, since: "2026-12-30T00:00:00Z" } }), true);
});
