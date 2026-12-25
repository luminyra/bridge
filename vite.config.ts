import { readFileSync } from "node:fs";

import { embedConsoles, lookFirst } from "@luminyra/console/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

import { names } from "./src/places.ts";

// bridge is a static site in dist/. `pnpm dev` passes /api/<service>/ on to
// the service that <SERVICE>_SERVER names, as deploy/ does, and reads
// public/config.json, which is not in git.
const proxy = Object.fromEntries(
  names.flatMap((name) => {
    const target = process.env[`${name.toUpperCase()}_SERVER`];
    return target ? [[`/api/${name}`, { target, changeOrigin: true, rewrite: (path: string) => path.slice(`/api/${name}`.length) }]] : [];
  }),
);

// The consoles embedded here are the dependencies called <service>-console.
const { dependencies } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8")) as { dependencies: Record<string, string> };
const consoles = Object.keys(dependencies).filter((name) => /^[a-z]+-console$/.test(name));

export default defineConfig({
  base: "./",
  plugins: [embedConsoles(consoles), react(), tailwindcss(), lookFirst()],
  build: { outDir: "dist", emptyOutDir: true, assetsDir: "assets" },
  server: { proxy },
});
