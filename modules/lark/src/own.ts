import type { Product } from "@luminyra/console/console";
import { type ConsoleMutationMeta, createQueryClient } from "@luminyra/console/lib/query";

import { errorAction } from "@/components/raw";
import { ApiError } from "@/lib/api";
import { productArt } from "@/product-art";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ConsoleMutationMeta;
  }
}

export const product: Product = { name: "lark", ...productArt, errorAction, rereads: true };

// unsure says that a change may have been made although its answer was none,
// or that the page behind the form is older than what lark has: another
// operator was faster, or the member left. The pages then show what is there.
const unsure = (error: Error) => !(error instanceof ApiError) || error.status === 0 || error.status >= 500 || /_(SETTLED|CHANGED|NOT_FOUND|NOT_RECALLABLE)$/.test(error.reason);

export const queryClient = (onExpired: () => void) => createQueryClient({ onExpired, changedAnyway: unsure });
