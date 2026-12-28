import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { names } from "../src/places.ts";
import operatorConfig, { type OperatorConfig } from "./operator-config.js";

export const localPath = fileURLToPath(new URL("../config/deck.json", import.meta.url));
export function localConfig(preview: boolean): OperatorConfig | undefined {
  let text: string;
  try {
    text = readFileSync(localPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  try {
    return operatorConfig(JSON.parse(text), names, preview);
  } catch (error) {
    throw new Error("Invalid config/deck.json: " + (error as Error).message);
  }
}

export function publicConfig(cfg: OperatorConfig) {
  return {
    issuer: cfg.issuer,
    client_id: cfg.client_id,
    internal_app_ids: cfg.internal_app_ids,
    look_domain: cfg.look_domain,
    services: Object.fromEntries(
      Object.entries(cfg.services).map(([name, s]) => [
        name,
        {
          server: "/api/" + name + "/",
          client_id: s.client_id,
          public_url: s.public_url,
        },
      ]),
    ),
  };
}
