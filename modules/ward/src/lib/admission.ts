import type { App } from "./api.ts";

// Older servers only expose the identifier list. On newer ones, providers
// may still create accounts when that list is empty.
export function admission(app?: Pick<App, "signUp" | "admission">) {
  return app?.admission || (app?.signUp.length ? "open" : "closed");
}

export function signUpLabel(app?: Pick<App, "signUp" | "admission">) {
  return ({
    open: "apps.signUpOpen",
    closed: "apps.signUpClosed",
    invite_only: "apps.signUpInvite",
  } as const)[admission(app)];
}

export function signUpRequest(app: Pick<App, "admission">, identifiers: string[], mode: App["admission"]) {
  // Avoid overriding an unrelated policy update when editing identifiers.
  return app.admission && mode !== app.admission ? { identifiers, admission: mode } : { identifiers };
}
