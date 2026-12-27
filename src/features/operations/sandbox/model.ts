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

export const leases = z.object({ leases: z.array(lease) });
export const templates = z.object({ templates: z.array(template) });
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

// Atoll sets the expiry relative to the time of submission. A request that
// would leave the existing expiry unchanged also succeeds on the server.
export function extension(lease: Pick<Lease, "expires_at" | "max_expires_at">, now: number) {
  const min = Math.max(1, Math.floor((Date.parse(lease.expires_at) - now) / 1000) + 1);
  const max = Math.floor((Date.parse(lease.max_expires_at) - now) / 1000);
  return { min, max };
}

export function bytes(n: number) {
  if (n < 1024) return n + " B";
  if (n < 1024 ** 2) return (n / 1024).toFixed(1) + " KiB";
  if (n < 1024 ** 3) return (n / 1024 ** 2).toFixed(1) + " MiB";
  return (n / 1024 ** 3).toFixed(2) + " GiB";
}
