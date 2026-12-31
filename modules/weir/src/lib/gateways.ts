import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { api } from "@/lib/api";
import { qk } from "@/lib/query-keys";

export const gatewaysPath = "/weir/v1/admin/gateways";

const count = z.int().nonnegative();
const snapshot = z.object({
  mode: z.enum(["serve", "control"]), revision: count, draft: z.string().min(1),
  changes: z.object({ routes: z.array(z.string()), providers: z.array(z.string()) }),
  releases: z.array(z.object({
    revision: count, created_at: z.string(), source: count, routes: count, providers: count,
  })),
  nodes: z.array(z.object({
    id: z.string().min(1), version: z.string(), revision: count, inflight: count, requests: count,
    online: z.boolean(), draining: z.boolean(), applied_drain: z.boolean(), seen_at: z.string(), error: z.boolean(),
    // reason is why a node did not apply a release.
    reason: z.string().optional(),
  })),
});
export type Snapshot = z.infer<typeof snapshot>;

// gatewaysQuery is what the independent gateways serve and the draft that
// is not published yet. A weir older than them answers 404.
export const gatewaysQuery = queryOptions({
  queryKey: qk.gateways(),
  queryFn: async () => snapshot.parse(await api.get(gatewaysPath)),
  retry: false,
});
