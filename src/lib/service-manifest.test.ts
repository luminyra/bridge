import assert from "node:assert/strict";
import { test } from "node:test";

import {
  appendServiceContext,
  createServiceContext,
  isTrustedServiceOrigin,
  parseServiceManifest,
  safeParseServiceManifest,
} from "./service-manifest.ts";

const native = {
  serviceId: "orders",
  displayName: "订单",
  category: "business" as const,
  entry: { mode: "native" as const },
  requiredPermissions: ["order.read"],
  supportedAppScope: ["app_demo"],
};

test("service manifests support all three entry modes", () => {
  for (const entry of [
    native.entry,
    { mode: "embedded" as const, url: "https://orders.example.com/ops" },
    { mode: "external" as const, url: "/apps/orders" },
  ]) {
    const manifest = parseServiceManifest({ ...native, entry });
    assert.equal(manifest.entry.mode, entry.mode);
    assert.equal(manifest.contextProtocolVersion, "v1");
  }
});

test("embedded and external entries require safe URLs", () => {
  for (const entry of [
    { mode: "embedded", url: "https://orders.example.com/ops" },
    { mode: "external", url: "/apps/orders" },
  ]) assert.equal(safeParseServiceManifest({ ...native, entry }).success, true);

  for (const entry of [
    { mode: "embedded" },
    { mode: "external", url: "javascript:alert(1)" },
    { mode: "embedded", url: "https://user:password@orders.example.com" },
    { mode: "native", url: "/apps/orders" },
  ]) assert.equal(safeParseServiceManifest({ ...native, entry }).success, false);
});

test("service context always includes a protocol version and trace id", () => {
  const context = createServiceContext({
    appId: "app_demo",
    userId: "user_demo",
    locale: "zh-CN",
    timezone: "Asia/Singapore",
    permissions: ["order.read"],
    traceId: "trace_demo",
  });
  assert.deepEqual(context, {
    appId: "app_demo",
    userId: "user_demo",
    locale: "zh-CN",
    timezone: "Asia/Singapore",
    permissions: ["order.read"],
    traceId: "trace_demo",
    contextVersion: "v1",
  });
});

test("external URLs carry only encoded public context", () => {
  const context = createServiceContext({ appId: "app_demo", locale: "zh-CN", timezone: "Asia/Singapore", permissions: [], traceId: "trace_demo" });
  const relative = appendServiceContext("/orders?tab=open", context);
  assert.match(relative, /^\/orders\?tab=open&deck_context=[A-Za-z0-9_-]+$/);
  const absolute = appendServiceContext("https://orders.example.com/ops", context);
  assert.match(absolute, /^https:\/\/orders\.example\.com\/ops\?deck_context=[A-Za-z0-9_-]+$/);
  assert.doesNotMatch(relative, /token|secret|bearer/i);
});

test("postMessage origin checks reject unknown and opaque origins", () => {
  assert.equal(isTrustedServiceOrigin("https://orders.example.com", "https://orders.example.com/ops"), true);
  assert.equal(isTrustedServiceOrigin("https://evil.example.com", "https://orders.example.com/ops"), false);
  assert.equal(isTrustedServiceOrigin("null", "https://orders.example.com/ops"), false);
  assert.equal(isTrustedServiceOrigin("https://deck.example.com", "/apps/orders"), false);
});
