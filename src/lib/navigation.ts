import type { Name } from "../places";
import en from "../locales/en.json" with { type: "json" };
import zh from "../locales/zh.json" with { type: "json" };

// The rail and command menu group services by purpose. Their scope stays
// independent: ward follows the picked app, while coffer is platform-wide.
const order = ["security", "apps", "traffic", "ai", "operations"] as const;
export const groupOf: Readonly<Record<Name, (typeof order)[number]>> = {
  ward: "security",
  coffer: "security",
  bell: "apps",
  till: "apps",
  mast: "apps",
  beacon: "apps",
  crate: "apps",
  murmur: "apps",
  lark: "apps",
  parley: "apps",
  quay: "traffic",
  pier: "traffic",
  weir: "ai",
  fleet: "ai",
  berth: "ai",
  atoll: "operations",
  isle: "operations",
  crew: "operations",
  tide: "operations",
  tug: "operations",
};

// Both the directory and the command menu understand both languages, even
// when the operator has never switched the console's language.
export function serviceKeywords(name: Name, includeDescription = false) {
  const group = groupOf[name];
  const aliases = name === "ward" ? ["IAM", "Identity", "身份", en.apps.users, zh.apps.users] : name === "pier" ? ["NATS", "WebSocket", "TCP", "长连接", "gateway"] : [];
  const about = includeDescription ? [en.services[name].about, zh.services[name].about] : [];
  return [name, en.services[name].name, zh.services[name].name, ...aliases, en.nav.groups[group], zh.nav.groups[group], ...about];
}

export function serviceGroups<T extends { name: Name }>(visible: T[]) {
  return order.flatMap((group) => {
    const services = visible.filter((s) => groupOf[s.name] === group);
    return services.length ? [{ group, services }] : [];
  });
}

export function matchingServices<T extends { name: Name }>(list: T[], query: string): T[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return list;
  return list.filter(({ name }) => {
    const fields = serviceKeywords(name, true).map((word) => word.toLowerCase());
    return terms.every((term) => fields.some((field) => field.includes(term)));
  });
}
