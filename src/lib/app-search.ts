import type { App } from "./ward-api";

// Both app pickers search the whole visible catalog before pagination.
export function matchingApps(list: App[], query: string) {
  const term = query.trim().toLowerCase();
  return term ? list.filter((a) => [a.name, a.appId].some((v) => v.toLowerCase().includes(term))) : list;
}
