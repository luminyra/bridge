import type { Connection } from "@luminyra/console/embed";
import { WardClient } from "@luminyra/ward";

import { sdkHttpOptions } from "./sdk.ts";

// Ward additionally scopes requests to the signed-in application and uses
// an HttpOnly cookie for public session operations.
export function createWardClient(
  connection: Pick<Connection, "server" | "bearer" | "expired">,
  appId: string,
  language?: () => string,
): WardClient {
  return new WardClient({ ...sdkHttpOptions(connection, { wardSession: true, language }), appId });
}
