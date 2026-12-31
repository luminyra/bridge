import type { Product } from "@luminyra/console/console";
import { mutations } from "@luminyra/console/lib/cache";
import { type ConsoleMutationMeta, createQueryClient } from "@luminyra/console/lib/query";

import { errorAction } from "@/components/raw";
import { answered } from "@/lib/idempotency";
import { productArt } from "@/product-art";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ConsoleMutationMeta;
  }
}

export const product: Product = { name: "coffer", ...productArt, errorAction };

// Whether a change was made is unknown when the way to coffer or coffer
// itself failed, and a refusal may say that something changed meanwhile: the
// pages behind a form then show what is there.
export function queryClient(onExpired: () => void) {
  const client = createQueryClient({ onExpired, changedAnyway: (error) => !answered(error) || (error as { status?: number }).status === 409 });
  // A form's values, which may hold a secret, are dropped as it closes.
  client.setDefaultOptions({ ...client.getDefaultOptions(), mutations: { ...mutations, gcTime: 0 } });
  return client;
}
