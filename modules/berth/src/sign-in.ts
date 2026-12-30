import { segment, type Berth } from "./api.ts";

// A sign-in to a plugin's server leaves Deck for the authorization server and
// comes back with these in the query. Berth connects nothing before Deck
// passes the ticket on with the session of whoever is signed in here, so that
// nobody's account ends up in an installation of somebody else.
export type Return = { install: string; outcome: string; ticket: string };

export function readReturn(search: string): { back?: Return; rest: string } {
  const query = new URLSearchParams(search);
  const install = query.get("berth_install"), outcome = query.get("berth_auth"), ticket = query.get("berth_ticket") ?? "";
  for (const name of ["berth_install", "berth_auth", "berth_ticket"]) query.delete(name);
  const rest = query.size ? "?" + query : "";
  return install && outcome ? { back: { install, outcome, ticket }, rest } : { rest: search };
}

let waiting: Return | undefined;

// keepReturn takes the answer out of the address bar, once, until the console
// is drawn.
export function keepReturn() {
  const { back, rest } = readReturn(location.search);
  if (!back) return;
  waiting = back;
  history.replaceState(history.state, "", location.pathname + rest + location.hash);
}

export function takeReturn() {
  const back = waiting;
  waiting = undefined;
  return back;
}

// finishSignIn passes the ticket on. An older Berth has finished by itself
// and says ok.
export async function finishSignIn(api: Pick<Berth, "request">, back: Return, failed: string) {
  if (back.outcome === "ok") return;
  if (back.outcome !== "confirm" || !back.ticket) throw new Error(failed);
  await api.request("installs/" + segment(back.install) + ":completeAuthorization", "POST", { ticket: back.ticket });
}
