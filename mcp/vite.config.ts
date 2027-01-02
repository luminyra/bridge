import path from "node:path";

import { defineConfig } from "vite";

// Bundles deck-mcp with its dependencies into one file for its image.
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  ssr: { noExternal: true },
  build: {
    ssr: path.join(import.meta.dirname, "src/main.ts"),
    target: "node24",
    outDir: path.join(import.meta.dirname, "dist"),
    emptyOutDir: true,
    minify: false,
    rolldownOptions: { output: { entryFileNames: "main.js", codeSplitting: false } },
  },
});
