import { ApiError } from "./api.ts";

// A Device is an authorization the admin approves on the vendor's page.
export interface Device {
  authorization_url: string;
  user_code: string;
  expires_in: number;
  interval: number;
}

const passing = (e: unknown) => !(e instanceof ApiError) || e.status === 429 || e.status >= 500;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

// approval asks until the authorization is approved, true, or until runs out,
// false. An answer that did not come through is asked for again; a refusal is
// thrown.
export async function approval(ask: () => Promise<{ status?: string } | undefined>, interval: number, until: number, signal: AbortSignal, wait = pause, now = Date.now): Promise<boolean> {
  while (now() < until) {
    await wait(Math.max(interval, 2) * 1000, signal);
    if (signal.aborted) return false;
    try {
      if ((await ask())?.status !== "pending") return true;
    } catch (e) {
      if (!passing(e)) throw e;
    }
  }
  return false;
}
