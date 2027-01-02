import assert from "node:assert/strict";
import { after, before, type TestContext } from "node:test";
import { type Browser, chromium, type Page } from "playwright";
import { preview, type PreviewServer } from "vite";
import { refusedByProxy } from "../look/mock.ts";
import { builtDeck } from "./built.ts";

let browser: Browser;
let server: PreviewServer;
let deck: Awaited<ReturnType<typeof builtDeck>>;

before(async () => {
  deck = await builtDeck();
  server = await preview(deck.options);
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  await server?.close();
  await deck?.remove();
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
