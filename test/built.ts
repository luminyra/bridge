import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, type InlineConfig } from "vite";
import { fixtureBrandArt } from "./brand-art.ts";

// Deck on the made-up data of look/, as the browser tests open it. Run with
// --test-global-setup=./test/built.ts, all files of a run share one build. A
// file that runs without it builds its own.
const shared = "DECK_TEST_DIST";

const optionsFor = (outDir: string) => ({
  configFile: path.join(import.meta.dirname, "../look/vite.config.ts"),
  plugins: [fixtureBrandArt()],
  logLevel: "error",
  build: { outDir, emptyOutDir: true, reportCompressedSize: false },
  preview: { port: 0, host: "127.0.0.1" },
}) satisfies InlineConfig;

async function buildDeck() {
  const dist = await mkdtemp(path.join(tmpdir(), "deck-look-"));
  try {
    await build(optionsFor(dist));
  } catch (e) {
    await rm(dist, { recursive: true });
    throw e;
  }
  return dist;
}

// builtDeck gives the options to preview the build with, and what removes the
// build if it is the caller's own.
export async function builtDeck() {
  const given = process.env[shared];
  const dist = given ?? (await buildDeck());
  return { options: optionsFor(dist), remove: async () => void (given || (await rm(dist, { recursive: true }))) };
}

// Node runs these once, around all files. The files inherit the environment.
export async function globalSetup() {
  process.env[shared] = await buildDeck();
}

export async function globalTeardown() {
  const dist = process.env[shared];
  if (dist) await rm(dist, { recursive: true });
}
