import type { Name } from "../places";

// The rail and command menu group services by purpose. Their scope stays
// independent: ward follows the picked app, while coffer is platform-wide.
const order = ["security", "apps", "traffic", "ai", "operations"] as const;
const groupOf: Record<Name, (typeof order)[number]> = {
  ward: "security",
  coffer: "security",
  bell: "apps",
  till: "apps",
  mast: "apps",
  crate: "apps",
  murmur: "apps",
  lark: "apps",
  quay: "traffic",
  weir: "ai",
  fleet: "ai",
  berth: "ai",
  atoll: "operations",
  isle: "operations",
  crew: "operations",
  tide: "operations",
  tug: "operations",
};

export function serviceGroups<T extends { name: Name }>(visible: T[]) {
  return order.flatMap((group) => {
    const services = visible.filter((s) => groupOf[s.name] === group);
    return services.length ? [{ group, services }] : [];
  });
}
