import { z } from "zod";

// tug ps -json checks that each PID still belongs to the service. It does
// not probe readiness or report deployments on other hosts.
const name = z.string().regex(/^[a-z][a-z0-9-]{0,30}$/);
const service = z.object({
  name,
  pid: z.int().nonnegative(),
  address: z.string().regex(/^(?:https?|wss?):\/\/[^\s/?#@]+$/).optional(),
  after: z.array(name).default([]),
});

export const snapshot = z.object({
  observedAt: z.iso.datetime({ offset: true }),
  services: z.array(service),
});
export type Snapshot = z.infer<typeof snapshot>;
export type State = "all" | "running" | "stopped";

export function matching({ services }: Snapshot, state: State, search: string) {
  const query = search.toLowerCase().trim();
  return services.filter(({ name, address, pid }) => {
    if (state !== "all" && (state === "running") !== (pid > 0)) return false;
    return !query || name.includes(query) || address?.toLowerCase().includes(query) || (pid > 0 && String(pid) === query);
  });
}

export function dependents({ services }: Snapshot) {
  const result = new Map<string, string[]>();
  for (const service of services) {
    for (const upstream of new Set(service.after)) {
      const names = result.get(upstream) ?? [];
      names.push(service.name);
      result.set(upstream, names);
    }
  }
  return result;
}
