import { z } from "zod";

// These are the public tenant responses. Provider IDs, image names and
// credentials are not needed to operate the caller's own leases.
const resources = z.object({
  version: z.number(),
  cpu: z.number(),
  memory_mib: z.number(),
  disk_mib: z.number().optional(),
});

const lease = resources.extend({
  id: z.uuid(),
  template: z.string(),
  state: z.enum(["queued", "starting", "running", "stopping", "ended"]),
  created_at: z.string(),
  expires_at: z.string(),
  max_expires_at: z.string(),
  ended_at: z.string().optional(),
  end_reason: z.string().optional(),
});

const template = resources.extend({
  name: z.string(),
  default_ttl_seconds: z.number(),
  max_ttl_seconds: z.number(),
  public: z.boolean(),
  domains: z.array(z.string()).nullable(),
  previews: z.boolean(),
});

export const leases = z.object({ leases: z.array(lease), active_only: z.boolean().optional() });
export const templates = z.object({ templates: z.array(template) });
const preview = z.object({
  id: z.string(),
  port: z.number(),
  created_at: z.string(),
  expires_at: z.string(),
});
export const previews = z.object({
  previews: z.array(preview).catch([]),
  mode: z.enum(["integrated", "standalone", "disabled", "unknown"]).catch("unknown"),
});
export const createdPreview = preview.extend({
  url: z.string().url(),
  mode: z.enum(["integrated", "standalone", "disabled", "unknown"]).catch("unknown"),
});
export const sample = z.object({
  at: z.string(),
  cpu: z.number().nullable(),
  cpuLimit: z.number(),
  memory: z.number(),
  memoryLimit: z.number(),
  pids: z.number(),
  readBytes: z.number(),
  writeBytes: z.number(),
});

export type Lease = z.infer<typeof lease>;
export type Template = z.infer<typeof template>;
export type Preview = z.infer<typeof preview>;
export type PreviewMode = z.infer<typeof previews>["mode"];

// Older servers ignore the filter. Only the explicit marker allows us to
// treat the second response as a separate window of active leases.
export async function inventory(read: (path: string) => Promise<unknown>) {
  const recent = leases.parse(await read("/v1/leases")).leases;
  if (recent.length < 100) return { boxes: recent, limited: false };
  const active = leases.parse(await read("/v1/leases?active=true"));
  if (!active.active_only) return { boxes: recent, limited: true };
  const byID = new Map(active.leases.map((l) => [l.id, l]));
  for (const row of recent) if (row.state === "ended" && !byID.has(row.id)) byID.set(row.id, row);
  return { boxes: [...byID.values()], limited: active.leases.length >= 100 };
}

export function extended(previous: Pick<Lease, "id" | "expires_at">, response: unknown) {
  const result = lease.pick({ id: true, expires_at: true }).safeParse(response);
  return result.success && result.data.id === previous.id && Date.parse(result.data.expires_at) > Date.parse(previous.expires_at);
}

// Atoll sets the expiry relative to the time of submission. A request that
// would leave the existing expiry unchanged also succeeds on the server.
export function extension(lease: Pick<Lease, "expires_at" | "max_expires_at">, now: number) {
  // The server truncates the resulting timestamp to whole seconds.
  const second = Math.floor(now / 1000);
  const min = Math.max(1, Math.floor(Date.parse(lease.expires_at) / 1000) - second + 1);
  const max = Math.floor(Date.parse(lease.max_expires_at) / 1000) - second;
  return { min, max };
}

export function bytes(n: number) {
  if (n < 1024) return n + " B";
  if (n < 1024 ** 2) return (n / 1024).toFixed(1) + " KiB";
  if (n < 1024 ** 3) return (n / 1024 ** 2).toFixed(1) + " MiB";
  return (n / 1024 ** 3).toFixed(2) + " GiB";
}
