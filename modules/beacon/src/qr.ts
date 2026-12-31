import { strToU8, zipSync } from "fflate";
import { encode, renderSVG } from "uqr";
import type { Link } from "./api";

const options = { border: 4, ecc: "M" } as const;
export function svg(url: string) {
  return renderSVG(url, options);
}
export function png(url: string) {
  const { data, size } = encode(url, options);
  const canvas = document.createElement("canvas");
  const scale = Math.ceil(1024 / size);
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "black";
  data.forEach((row, y) =>
    row.forEach((black, x) => {
      if (black) ctx.fillRect(x * scale, y * scale, scale, scale);
    }),
  );
  return canvas.toDataURL("image/png");
}
export function archive(links: Pick<Link, "name" | "code" | "url">[]) {
  const files: Record<string, Uint8Array> = {};
  links.forEach((item, i) => {
    // The code tells links with a long name in common apart.
    const name = Array.from(item.name.replace(/[^\p{L}\p{N}_-]/gu, "_")).slice(0, 40).join("");
    files[i + 1 + "-" + name + "-" + item.code.replace(/[^\w-]/g, "_") + ".svg"] = strToU8(svg(item.url));
  });
  return zipSync(files);
}
export function download(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
}
