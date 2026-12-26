import path from "node:path";

import { defineConfig, mergeConfig } from "vite";

import base from "../vite.config.ts";
import { mock } from "./mock.ts";

// bridge on made-up data, for looking at it: pnpm look

// The policy that deploy/nginx.conf.template serves, less ward's origin,
// which here is bridge's own.
const csp = "default-src 'self'; img-src 'self' data: https://images.luminyra.dev; style-src 'self'; style-src-attr 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export default defineConfig(async () =>
  mergeConfig(base, {
    root: path.join(import.meta.dirname, ".."),
    plugins: [await mock()],
    server: { host: "127.0.0.1", proxy: {} },
    preview: { host: "127.0.0.1", headers: { "Content-Security-Policy": csp } },
  }),
);
