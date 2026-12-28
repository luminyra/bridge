import type { KeeperName } from "./keepers";

export type Credential = "missing" | "ready" | "invalid" | "unused";

// A matching app with an omitted hint is how the protobuf services report no
// key. A wrong app or malformed response must never authorize a new key.
export function credentialOf(name: KeeperName, app: string, response: unknown): Credential | "brokenSettings" | undefined {
  if (!response || typeof response !== "object") return;
  const detail = response as Record<string, unknown>;
  const owner = name === "mast" || name === "till" ? detail : detail.app;
  if (!owner || typeof owner !== "object") return;
  const identity = owner as Record<string, unknown>;
  if (identity[name === "till" ? "id" : "appId"] !== app) return;
  if (identity.problem || identity.stopped) return "brokenSettings";
  if (name === "mast" && detail.eventsOnly === true) return "unused";
  if (detail.wardKeyProblem || (name === "bell" && identity.wardKeyRefused)) return "invalid";
  const hint = detail[name === "till" ? "ward_key_hint" : "wardKeyHint"];
  if (name === "till" && typeof hint !== "string") return;
  if (hint !== undefined && typeof hint !== "string") return;
  return hint ? "ready" : "missing";
}
