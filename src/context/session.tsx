import { createContext, useContext } from "react";

import type { Config } from "@/lib/config";
import type { Name } from "@/places";

// Session is the operator signed in at ward, to bridge's app there.
export interface Session {
  config: Config;
  // refused is a service whose own sign-in just failed, and why.
  refused?: { name: Name; error: Error };
  signOut: () => void;
  // expired ends the session, once ward no longer renews it.
  expired: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used within a signed-in console");
  return session;
}
