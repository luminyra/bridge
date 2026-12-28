import path from "node:path";
import { fixtureBrandArt } from "./brand-art.ts";
import { lookFirst } from "@luminyra/console/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { InlineConfig, Plugin } from "vite";
import { pathToFileURL } from "node:url";

// Exercise module redirects, session expiry and dialogs in isolation. Only
// these tests mount a module outside Deck, with a local mock and a temp build.
export async function moduleOptions(testDir: string, outDir: string): Promise<InlineConfig> {
  const name = path.basename(path.dirname(testDir));
  const module: { mock(): Plugin } = await import(pathToFileURL(path.join(testDir, "../look/mock.ts")).href);
  const attributes = name === "bell" ? "style-src-attr 'unsafe-inline'; " : "";
  const policy = `default-src 'self'; img-src 'self' data:; style-src 'self'; ${attributes}script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  return {
    configFile: false,
    root: path.join(import.meta.dirname, "fixture"),
    base: "./",
    plugins: [fixtureBrandArt(), react(), tailwindcss(), lookFirst(), module.mock()],
    resolve: { alias: { "/fixture.tsx": path.join(testDir, "fixture.tsx"), "@": path.join(testDir, "../src") } },
    logLevel: "error",
    build: { outDir, emptyOutDir: true, reportCompressedSize: false },
    preview: {
      host: "127.0.0.1",
      port: 0,
      ...(name === "ward" ? { allowedHosts: [".look.test"] } : { headers: { "Content-Security-Policy": policy } }),
    },
  };
}
