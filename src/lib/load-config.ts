import { shareLook } from "@luminyra/console/lib/look";

import { type Config, readConfig } from "./config";
import { i18n } from "./text";

export async function loadConfig(): Promise<Config> {
  const res = await fetch(new URL("config.json", document.baseURI), { cache: "no-store" });
  // A host that answers every path with index.html, as single-page hosts
  // and the dev server do, has no config.json either.
  const json: unknown = res.ok && res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  shareLook((json as { look_domain?: string } | null)?.look_domain);
  const cfg = readConfig(json, window.location.href);
  if (!cfg) throw new Error(i18n.t("login.unconfigured"));
  return cfg;
}
