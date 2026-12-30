import type { Module } from "@luminyra/console/embed";
import { RadioTower, Bell, Bot, Boxes, Container, CreditCard, Fingerprint, FolderOpen, GitBranch, KeyRound, type LucideIcon, Megaphone, MessagesSquare, Network, Newspaper, Puzzle, Route, Server, Sparkles, ToggleRight, Video } from "lucide-react";

import { type Name, names, places } from "./places";
import { type DeckServiceManifest, type ServiceCategory } from "./lib/service-manifest";

export interface Service {
  name: Name;
  icon: LucideIcon;
  // of is what its pages are about: the app picked in deck, or the platform.
  of: "app" | "platform";
  load: () => Promise<{ default: Module }>;
  /** Public entry contract used by the app service directory. */
  manifest: DeckServiceManifest;
  // may reads the answer to places.who, where being answered is not enough.
  may?: (who: unknown) => boolean;
}

// Each router and its translations have their own TypeScript project. Vite
// loads the local entry only when Deck needs that service.
const modules = import.meta.glob<{ default: Module }>("../modules/*/src/embed.tsx");
function load(name: Name) {
  const entry = modules[`../modules/${name}/src/embed.tsx`];
  if (!entry) throw new Error(`Missing console module: ${name}`);
  return entry;
}

// README.md, "Adding a console", says what else a new one needs.
const known: Record<Name, Omit<Service, "name" | "manifest"> & { manifest?: DeckServiceManifest }> = {
  fleet: { icon: Bot, of: "platform", load: load("fleet") },
  berth: { icon: Puzzle, of: "platform", load: load("berth") },
  atoll: { icon: Boxes, of: "platform", load: async () => ({ default: (await import("./features/operations/sandbox")).atoll }) },
  isle: { icon: Container, of: "platform", load: async () => ({ default: (await import("./features/operations/sandbox")).isle }) },
  crew: { icon: Network, of: "platform", load: async () => ({ default: (await import("./features/operations/scheduler")).crew }) },
  tide: { icon: GitBranch, of: "platform", load: async () => ({ default: (await import("./features/operations/scheduler")).tide }) },
  tug: { icon: Server, of: "platform", load: async () => ({ default: (await import("./features/operations/tug")).tug }) },
  pier: { icon: RadioTower, of: "platform", load: async () => ({ default: (await import("./features/operations/pier")).pier }) },
  ward: { icon: Fingerprint, of: "app", load: load("ward") },
  bell: { icon: Bell, of: "app", load: load("bell") },
  till: { icon: CreditCard, of: "app", load: load("till") },
  mast: { icon: ToggleRight, of: "app", load: load("mast") },
  beacon: { icon: Megaphone, of: "app", load: load("beacon") },
  crate: { icon: FolderOpen, of: "app", load: load("crate") },
  murmur: { icon: Newspaper, of: "app", load: load("murmur") },
  lark: { icon: MessagesSquare, of: "app", load: load("lark") },
  parley: { icon: Video, of: "app", load: load("parley") },
  quay: { icon: Route, of: "platform", load: load("quay") },
  weir: { icon: Sparkles, of: "platform", load: load("weir") },
  // Who manages nothing in one organization may in another, which its console
  // leads to.
  coffer: { icon: KeyRound, of: "platform", load: load("coffer"), may: (who) => (who as { manager?: boolean }).manager === true || !!(who as { organization_id?: string }).organization_id },
};

function nativeManifest(serviceId: Name, category: ServiceCategory): DeckServiceManifest {
  return {
    serviceId,
    displayName: serviceId,
    category,
    entry: { mode: "native", pluginId: serviceId },
    requiredPermissions: [],
    supportedAppScope: ["*"],
    contextProtocolVersion: "v1",
  };
}

export const services: Service[] = names.map((name) => {
  const definition = known[name];
  return {
    name,
    ...definition,
    manifest: definition.manifest ?? nativeManifest(name, definition.of === "app" ? "business" : "platform"),
  };
});

export const whoPath = (name: Name) => places[name].who;
