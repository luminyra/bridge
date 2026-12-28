import { wardConsoleAppId } from "@luminyra/console/lib/app-audience";
import type { Config } from "./config";

// Classify the Ward clients used to enter the consoles. A business app using
// those services (or sharing a user pool with a console) keeps its own type.
export function consoleClientIds(config: Config): Set<string> {
  const ids = new Set([wardConsoleAppId, config.client_id]);
  for (const service of Object.values(config.services)) if (service?.client_id) ids.add(service.client_id);
  return ids;
}
