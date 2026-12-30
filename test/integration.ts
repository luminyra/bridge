import assert from "node:assert/strict";
import { fixtureBrandArt } from "./brand-art.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, type TestContext } from "node:test";
import { type Browser, chromium, type Page } from "playwright";
import { build, preview, type InlineConfig, type PreviewServer } from "vite";
import { refusedByProxy } from "../look/mock.ts";

let browser: Browser;
let server: PreviewServer;
let dist: string;

before(async () => {
  dist = await mkdtemp(path.join(tmpdir(), "deck-integration-"));
  const options = {
    configFile: path.join(import.meta.dirname, "../look/vite.config.ts"),
    plugins: [fixtureBrandArt()],
    logLevel: "error",
    build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false },
  } satisfies InlineConfig;
  await build(options);
  server = await preview({ ...options, preview: { port: 0, host: "127.0.0.1" } });
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
  if (dist) await rm(dist, { recursive: true });
});

// Open the real Deck entry and let Look handle sign-in and service calls.
export async function openDeck(t: TestContext, address: string, prepare?: (page: Page) => Promise<void>, locale = "en-US") {
  const context = await browser.newContext({ locale, reducedMotion: "reduce" });
  // Every service call must be one that the image passes on, also when a test
  // answers it by itself.
  const refused: string[] = [];
  context.on("request", (request) => {
    const { pathname, search } = new URL(request.url());
    if (refusedByProxy(request.method(), pathname + search)) refused.push(`${request.method()} ${pathname}${search}`);
  });
  t.after(async () => {
    await context.close();
    assert.deepEqual(refused, [], "deploy/ does not let these through");
  });
  const page = await context.newPage();
  await prepare?.(page);
  const base = server.resolvedUrls!.local[0];
  await page.goto(base + "#/" + address);
  return page;
}
