import type { Standing } from "@/lib/keepers";

export const tones: Record<Standing, "ok" | "warn" | "bad"> = { on: "ok", off: "warn", broken: "bad" };
