import type { Callback } from "@luminyra/console/lib/oidc";
import { createWard } from "@luminyra/console/lib/ward";

import { type Name, names } from "../places";
import type { Config } from "./config";

// The operator signs in at ward once, to bridge's app. A service with an app
// of its own in ward, by its client_id, has a session of its own beside it,
// begun when the service is first opened: ward's sign-on then lets them
// through without asking.
export const main = createWard({ pending: "bridge.oidc", session: "bridge.session" });

export type Ward = typeof main;

const own = new Map<Name, Ward>();

// sessionOf is the session a service is called with.
export function sessionOf(config: Config, name: Name): Ward {
  if (!config.services[name]?.client_id) return main;
  let w = own.get(name);
  if (!w) own.set(name, (w = createWard({ pending: `bridge.${name}.oidc`, session: `bridge.${name}.session` })));
  return w;
}

// providerOf is the ward and the app that a service's operators sign in to.
export const providerOf = (config: Config, name: Name) => ({ issuer: config.issuer, client_id: config.services[name]?.client_id ?? config.client_id });

// answered is the service whose sign-in a callback answers, or undefined for
// bridge's own.
export function answered(config: Config, cb: Callback): Name | undefined {
  return names.find((name) => config.services[name]?.client_id && sessionOf(config, name).expects(cb));
}

// forgetAll drops every session of the tab.
export function forgetAll() {
  main.forget();
  for (const name of names) sessionStorage.removeItem(`bridge.${name}.session`);
  own.clear();
}
