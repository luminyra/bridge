import { readFileSync } from "node:fs";

import { lookFirst } from "@luminyra/console/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type ProxyOptions } from "vite";

import { names } from "./src/places.ts";

// deck is a static site in dist/. `pnpm dev` passes /api/<service>/ on to
// the service that <SERVICE>_SERVER names, as deploy/ does, and reads
// public/config.json, which is not in git.
// Share the nginx method/path allowlist. Reject traversal before proxy rewriting.
const routes = readFileSync(new URL("./deploy/berth.routes", import.meta.url), "utf8").trim().split(/\r?\n/);
const berth = new RegExp(`^(?:${routes.join("|")})$`);
const guard: ProxyOptions["bypass"] = (req) => {
  const path = req.url?.split("?")[0] ?? "";
  if (path.includes("..") || !berth.test(`${req.method}:${path}`)) return false;
};
const parley = new RegExp(`^(?:${readFileSync(new URL("./deploy/parley.routes", import.meta.url), "utf8").trim()})$`);
const guardParley: ProxyOptions["bypass"] = (req) => {
  if (!parley.test(`${req.method}:${req.url}`)) return false;
};
const proxy = Object.fromEntries(
  names.flatMap((name) => {
    const target = process.env[`${name.toUpperCase()}_SERVER`];
    return target ? [[`/api/${name}`, { target, changeOrigin: true, ...(name === "berth" && { bypass: guard }), ...(name === "parley" && { bypass: guardParley }), rewrite: (path: string) => path.slice(`/api/${name}`.length) }]] : [];
  }),
);

export default defineConfig({
  base: "./",
  resolve: { tsconfigPaths: true },
  // The design system ships source. Prebundle its peer imports too so Vite
  // never serves a transitive CommonJS entry directly to the browser.
  optimizeDeps: {
    exclude: ["@luminyra/console"],
    include: ["@base-ui/react/*", "@tanstack/react-table", "class-variance-authority", "cmdk", "i18next-browser-languagedetector", "react-day-picker", "react-day-picker/locale", "react-dom/client", "zod/v4/locales/en.js", "zod/v4/locales/zh-CN.js"],
  },
  plugins: [react(), tailwindcss(), lookFirst()],
  build: { outDir: "dist", emptyOutDir: true, assetsDir: "assets" },
  server: { proxy },
});
