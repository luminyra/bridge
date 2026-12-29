import { z } from "zod";

const count = z.int().nonnegative();
const wireStatus = z.object({
  control: z.boolean().optional(), can_write: z.boolean().optional(),
  live: z.boolean(), ready: z.boolean(), nats_connected: z.boolean(), identity_signing: z.boolean(),
  node: z.string().min(1), version: z.string(), connections: count, pending: count,
  admission: z.object({ total: count, waiting: count, sources: count, users: count }), services: z.array(z.string()),
});

export type ServiceRoute = { id: number; name: string; subject: string };

// Pier formats each route as "id name subject". Labels can contain spaces
// when the configured subject is separate. The subject excludes the RPC prefix.
export function parseRoute(value: string): ServiceRoute | undefined {
  const first = value.indexOf(" "), last = value.lastIndexOf(" ");
  const id = value.slice(0, first), name = value.slice(first + 1, last), subject = value.slice(last + 1);
  if (first < 1 || first === last || !/^\d+$/.test(id) || Number(id) < 1 || Number(id) > 65535 || !name || !subject || /\s/.test(subject)) return;
  return { id: Number(id), name, subject };
}

export function parseStatus(raw: unknown) {
  const parsed = wireStatus.safeParse(raw);
  if (!parsed.success) return;
  const { services, ...status } = parsed.data;
  const routes: ServiceRoute[] = [];
  const ids = new Set<number>();
  for (const value of services) {
    const route = parseRoute(value);
    if (!route || ids.has(route.id)) return;
    ids.add(route.id);
    routes.push(route);
  }
  return { ...status, routes: routes.sort((a, b) => a.id - b.id) };
}

export type Status = NonNullable<ReturnType<typeof parseStatus>>;
