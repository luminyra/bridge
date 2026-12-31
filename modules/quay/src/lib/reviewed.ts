import { toast } from "sonner";

import { ApiError } from "@/lib/api";

const outdated = ["DRAFT_CHANGED", "ACTIVE_CHANGED"];

// reviewed makes the change that a dialog has shown. When what it was about
// changed meanwhile, it says so and answers with nothing: the dialog closes as
// after a success, and the page behind it, read again, is reviewed before
// another try.
export async function reviewed<T>(change: () => Promise<T>): Promise<T | undefined> {
  try {
    return await change();
  } catch (e) {
    if (!(e instanceof ApiError) || !outdated.includes(e.reason ?? "")) throw e;
    toast.error(e.message, { duration: 10_000 });
  }
}
