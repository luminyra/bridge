import { readFile } from "node:fs/promises";
import path from "node:path";

import { lookFirst } from "@luminyra/console/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, mergeConfig, type Plugin, type UserConfig } from "vite";

import { localConfig, localPath, publicConfig } from "./deploy/local-config.ts";
import { proxyFor } from "./deploy/dev-proxy.ts";

// The example of a service entry (src/features/order-ops) embeds two pages.
// Only the development server has them.
const orderOps: Plugin = {
  name: "deck-order-ops",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [, page] = /^\/order-ops-(embedded|external)\.html(?:\?|$)/.exec(req.url ?? "") ?? [];
      if (!page) return next();
      readFile(path.join(import.meta.dirname, `look/order-ops/order-ops-${page}.html`)).then((html) => {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(html);
      }, next);
    });
  },
};

export const base: UserConfig = {
  base: "./",
  resolve: { tsconfigPaths: true },
  // The design system ships source. Prebundle its peer imports too so Vite
  // never serves a transitive CommonJS entry directly to the browser.
  optimizeDeps: {
    exclude: ["@luminyra/console"],
    include: ["@base-ui/react/*", "@tanstack/react-table", "class-variance-authority", "cmdk", "i18next-browser-languagedetector", "react-day-picker", "react-day-picker/locale", "react-dom/client", "zod/v4/locales/en.js", "zod/v4/locales/zh-CN.js"],
  },
  plugins: [react(), tailwindcss(), lookFirst(), orderOps],
  build: { outDir: "dist", emptyOutDir: true, assetsDir: "assets" },
  // Preserve Vite's default denials when adding the private operator file.
  server: { fs: { deny: [".env", ".env.*", "*.{crt,pem,key,p12,pfx,cer,der}", ".npmrc", ".yarnrc.yml", "**/.git/**", "**/config/deck.json"] } },
};

export default defineConfig(({ command, isPreview }) => {
  if (command !== "serve" || isPreview) return base;
  const cfg = localConfig(false);
  return mergeConfig(base, {
    server: { proxy: proxyFor(cfg) },
    plugins: [{ name: "deck-local-config", configureServer(server) {
      server.watcher.add(localPath);
      const reload = (path: string) => { if (path === localPath) void server.restart(); };
      server.watcher.on("add", reload).on("change", reload).on("unlink", reload);
      if (cfg) server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] !== "/config.json") return next();
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify(publicConfig(cfg)));
      });
    } }],
  } satisfies UserConfig);
});
