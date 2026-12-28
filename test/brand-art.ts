import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

// Browser fixtures exercise the image elements and their layout without
// depending on the production CDN. Other URLs, including avatars supplied
// by APIs, remain untouched so broken requests still fail the console audit.
const fixture = "data:image/webp;base64," + readFileSync(new URL("./fixture/brand.webp", import.meta.url)).toString("base64");
const artwork = /https:\/\/images\.luminyra\.dev\/luminyra\/(?:github\/[a-z-]+\/(?:logo|cover)-v\d+|assets\/sha256\/[a-f0-9]{64})\.(?:webp|svg)(?:\?v=\d+)?/g;
const replaceArt = (source: string) => source.replace(artwork, fixture);

export function fixtureBrandArt(): Plugin {
  return {
    name: "fixture-brand-art",
    enforce: "pre",
    transform(source, id) {
      if (/\/(?:src\/main\.tsx|product-art\.ts|lib\/brand-images\.ts)$/.test(id)) return replaceArt(source);
    },
    transformIndexHtml: { order: "pre", handler: replaceArt },
  };
}
