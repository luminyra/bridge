import type { Product } from "@luminyra/console/console";
import { type ConsoleMutationMeta, createQueryClient } from "@luminyra/console/lib/query";

import { BulkError } from "@/lib/bulk";
import { productArt } from "@/product-art";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ConsoleMutationMeta;
  }
}

export const product: Product = { name: "weir", ...productArt };

// A bulk change that failed for some items was done for others.
export const queryClient = (onExpired: () => void) => createQueryClient({ onExpired, changedAnyway: (error) => error instanceof BulkError && error.partial });
