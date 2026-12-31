import type { Product } from "@luminyra/console/console";
import { type ConsoleMutationMeta, createQueryClient } from "@luminyra/console/lib/query";

import { errorAction } from "@/components/raw";
import { productArt } from "@/product-art";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ConsoleMutationMeta;
  }
}

export const product: Product = { name: "crate", ...productArt, errorAction, rereads: true };

export const queryClient = (onExpired: () => void) => createQueryClient({ onExpired });
