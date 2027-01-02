import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createServer as createVite } from "vite";

import { guarded, passes, proxyFor } from "../../deploy/dev-proxy.ts";
import { type Name, names, places } from "../places.ts";
import { enrollmentPaths } from "./enrollment.ts";

const read = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const requestsIn = (path: string) => read(path).split("\n").filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(" ") as ["pass" | "refuse", string, string]);
const requests = requestsIn("test/proxy-requests.txt");

test("nginx guards the services that have a route file, and each has requests to test", () => {
  const listed = /case "\$name" in\n\s+([a-z|]+)\)\n\s+allow=/.exec(read("deploy/services.envsh"))?.[1].split("|");
  assert.deepEqual(listed, guarded);
  for (const name of guarded) for (const verdict of ["pass", "refuse"]) {
    assert.ok(requests.some(([v, , url]) => v === verdict && url.startsWith(`/api/${name}/`)), `${name}: ${verdict}`);
  }
});

test("the proxy passes the console's own reads of who the operator is and of enrollments", () => {
  for (const name of names) assert.ok(passes(name, "GET", `/api/${name}${places[name].who}`), name);
  for (const [name, path] of Object.entries(enrollmentPaths)) {
    assert.ok(passes(name as Name, "GET", `/api/${name}${path}?app_id=store-1`), name);
    assert.ok(passes(name as Name, "POST", `/api/${name}${path}`), name);
  }
});

// test/image.sh sends the same requests to nginx.
test("the dev proxy passes on what the image does, as it was sent", async (t) => {
  const seen: string[] = [];
  const upstream = createServer((req, res) => {
    seen.push(req.method + " " + req.url);
    res.end();
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve) => upstream.close(() => resolve())));
  const root = await mkdtemp(join(tmpdir(), "deck-proxy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const service = { upstream: "http://127.0.0.1:" + (upstream.address() as AddressInfo).port };
  const proxy = proxyFor({ mcp: { upstream: service.upstream, public_url: "http://127.0.0.1/mcp" }, services: Object.fromEntries(names.map((name) => [name, service])) });
  const vite = await createVite({ configFile: false, root, appType: "custom", logLevel: "error", server: { host: "127.0.0.1", port: 0, proxy } });
  t.after(() => vite.close());
  await vite.listen();
  const { port } = vite.httpServer!.address() as AddressInfo;
  for (const [verdict, method, url] of [...requests, ...requestsIn("test/mcp-requests.txt")]) {
    seen.length = 0;
    // fetch would resolve a path that climbs.
    const status = await new Promise((resolve, reject) => {
      request({ host: "127.0.0.1", port, method, path: url }, (res) => res.resume().on("end", () => resolve(res.statusCode))).on("error", reject).end();
    });
    assert.equal(status, verdict === "pass" ? 200 : 404, `${method} ${url}`);
    assert.deepEqual(seen, verdict === "pass" ? [`${method} ${url.replace(/^\/api\/[a-z]+/, "")}`] : [], `${method} ${url}`);
  }
});
