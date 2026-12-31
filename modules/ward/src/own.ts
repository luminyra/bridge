import type { Product } from "@luminyra/console/console";
import { type ConsoleMutationMeta, createQueryClient } from "@luminyra/console/lib/query";

import { errorAction } from "@/components/raw";
import { unsure } from "@/lib/failure";
import { productArt } from "@/product-art";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ConsoleMutationMeta;
  }
}

export const product: Product = { name: "ward", ...productArt, errorAction };

// What may have changed all the same is read again.
export const queryClient = (onExpired: () => void) => createQueryClient({ onExpired, changedAnyway: unsure });
