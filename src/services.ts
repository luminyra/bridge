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
  ward: { icon: Fingerprint, of: "app", load: () => import("ward-console/embed") },
  bell: { icon: Bell, of: "app", load: () => import("bell-console/embed") },
  till: { icon: CreditCard, of: "app", load: () => import("till-console/embed") },
  mast: { icon: ToggleRight, of: "app", load: () => import("mast-console/embed") },
  crate: { icon: FolderOpen, of: "app", load: () => import("crate-console/embed") },
  murmur: { icon: Newspaper, of: "app", load: () => import("murmur-console/embed") },
  lark: { icon: MessagesSquare, of: "app", load: () => import("lark-console/embed") },
  quay: { icon: Route, of: "platform", load: () => import("quay-console/embed") },
  weir: { icon: Sparkles, of: "platform", load: () => import("weir-console/embed") },
  // Who manages nothing in one organization may in another, which its console
  // leads to.
  coffer: { icon: KeyRound, of: "platform", load: () => import("coffer-console/embed"), may: (who) => (who as { manager?: boolean }).manager === true || !!(who as { organization_id?: string }).organization_id },
};

export const services: Service[] = names.map((name) => ({ name, ...known[name] }));

export const whoPath = (name: Name) => places[name].who;
