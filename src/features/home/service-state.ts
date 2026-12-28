import type { Attention } from "@luminyra/console/embed";
import type { Standing } from "@/context/services";

export const states = ["alert", "waiting", "clear", "apart", "reading"] as const;
export type ServiceState = (typeof states)[number];

// Each service occupies one cell. An alert takes precedence over pending work.
export function serviceState(standing: Standing, result?: Attention): ServiceState {
  if (standing === "failed") return "alert";
  if (standing === "apart") return "apart";
  if (standing === "asking" || !result || result === "loading") return "reading";
  return result === "both" ? "alert" : result;
}
