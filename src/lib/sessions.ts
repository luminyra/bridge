import type { Callback } from "@luminyra/console/lib/oidc";
import { createWard } from "@luminyra/console/lib/ward";

import { type Name, names } from "../places";
import type { Config } from "./config";

// The operator signs in at ward once, to deck's app. A service with an app
// of its own in ward, by its client_id, has a session of its own beside it,
// begun when the service is first opened: ward's sign-on then lets them
// through without asking.
export const main = createWard({ pending: "deck.oidc", session: "deck.session" });

export type Ward = typeof main;

const own = new Map<Name, Ward>();

// Keep the service rail in sync even when a session ends in a request made
// by deck itself, outside the embedded console (e.g. a user search).
const ended = new Set<(name: Name) => void>();

export function onServiceEnd(listener: (name: Name) => void) {
  ended.add(listener);
  return () => { ended.delete(listener); };
}

export function endService(config: Config, name: Name) {
  const session = sessionOf(config, name);
  if (session === main) return;
  session.forget();
  for (const notify of ended) notify(name);
}

// sessionOf is the session a service is called with.
export function sessionOf(config: Config, name: Name): Ward {
  if (!config.services[name]?.client_id) return main;
  let w = own.get(name);
  if (!w) own.set(name, (w = createWard({ pending: `deck.${name}.oidc`, session: `deck.${name}.session` })));
  return w;
}

// Omitting name always means deck itself, even when ward's console has an
// app of its own.
export const providerOf = (config: Config, name?: Name) => ({ issuer: config.issuer, client_id: (name && config.services[name]?.client_id) ?? config.client_id });

// A tab can outlive a configuration change. Never send its old token to a
// service now configured for a different issuer or app.
export function signedIn(config: Config, name?: Name) {
  const session = name ? sessionOf(config, name) : main;
  const stored = session.provider();
  const expected = providerOf(config, name);
  return stored?.client_id === expected.client_id && stored.issuer === expected.issuer;
}

// answered is the service whose sign-in a callback answers, or undefined for
// deck's own.
export function answered(config: Config, cb: Callback): Name | undefined {
  return names.find((name) => config.services[name]?.client_id && sessionOf(config, name).expects(cb));
}

// forgetAll drops every session of the tab.
export function forgetAll() {
  main.forget();
  for (const name of names) sessionStorage.removeItem(`deck.${name}.session`);
  own.clear();
}
