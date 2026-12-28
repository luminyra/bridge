import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createServer as createVite } from "vite";
import { proxyFor } from "../../deploy/dev-proxy.ts";

test("Pier's development proxy forwards only the status read, preserving the bearer and removing browser cookies", async (t) => {
  const seen: string[] = [];
  const upstream = createServer((req, res) => {
    seen.push(req.method + " " + req.url);
    res.end(JSON.stringify({ token: req.headers.authorization, cookie: req.headers.cookie, origin: req.headers.origin }));
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => upstream.close(() => resolve())));
  const root = await mkdtemp(join(tmpdir(), "deck-pier-proxy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const proxy = proxyFor({ services: { pier: { upstream: "http://127.0.0.1:" + (upstream.address() as AddressInfo).port } } });
  const vite = await createVite({ configFile: false, root, appType: "custom", logLevel: "error", server: { host: "127.0.0.1", port: 0, proxy } });
  t.after(() => vite.close());
  await vite.listen();
  const base = "http://127.0.0.1:" + (vite.httpServer!.address() as AddressInfo).port + "/api/pier/";
  const status = await fetch(base + "v1/admin/status", { headers: { Authorization: "Bearer operator", Cookie: "session=private", Origin: "https://deck.example" } });
  assert.equal(status.status, 200);
  assert.deepEqual(await status.json(), { token: "Bearer operator" });
  for (const [path, method] of [["status", "GET"], ["metrics", "GET"], ["readyz", "GET"], ["v1/admin/command", "GET"], ["v1/admin/status/details", "GET"], ["v1/admin/status?app_id=shop", "GET"], ["v1/admin/status", "POST"], ["v1/admin/status", "HEAD"]]) {
    const denied = await fetch(base + path, { method });
    assert.equal(denied.status, 404, method + " " + path);
    await denied.arrayBuffer();
  }
  assert.deepEqual(seen, ["GET /v1/admin/status"]);
});
