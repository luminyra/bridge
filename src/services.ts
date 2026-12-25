import type { Module } from "@luminyra/console/embed";
import { Bell, CreditCard, Fingerprint, FolderOpen, KeyRound, type LucideIcon, MessagesSquare, Newspaper, Route, Sparkles, ToggleRight } from "lucide-react";

import { type Name, names, places } from "./places";

export interface Service {
  name: Name;
  icon: LucideIcon;
  // of is what its pages are about: the app picked in bridge, or the platform.
  of: "app" | "platform";
  // load brings its console, a chunk of its own. A service without one is not
  // shown.
  load?: () => Promise<{ default: Module }>;
  // may reads the answer to places.who, where being answered is not enough.
  may?: (who: unknown) => boolean;
}

// The services in the order of the rail. README.md, "Adding a console", says
// what else a new one needs.
const known: Record<Name, Omit<Service, "name">> = {
  ward: { icon: Fingerprint, of: "app" },
  bell: { icon: Bell, of: "app" },
  till: { icon: CreditCard, of: "app", load: () => import("till-console/embed") },
  mast: { icon: ToggleRight, of: "app" },
  crate: { icon: FolderOpen, of: "app" },
  murmur: { icon: Newspaper, of: "app" },
  lark: { icon: MessagesSquare, of: "app" },
  quay: { icon: Route, of: "platform" },
  weir: { icon: Sparkles, of: "platform" },
  coffer: { icon: KeyRound, of: "platform", may: (who) => (who as { manager?: boolean }).manager === true },
};

export const services: Service[] = names.map((name) => ({ name, ...known[name] }));

export const whoPath = (name: Name) => places[name].who;
