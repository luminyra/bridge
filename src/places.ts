// Every service that deck knows, and how to reach its console's API: under
// is the part of its paths that deck calls, which its nginx passes on and
// nothing else (deploy/services.envsh has the same list), and who a light
// request that is refused with 403 to whoever may not use the console. ward
// tells anyone who they are, and its operators alone what apps there are. The
// console of one that is apart switches its session between organizations, so it
// always has a session of its own. This file is read by Node too, for the dev
// server and the tests.
export const places = {
  ward: { under: "/v1/", who: "/v1/apps" },
  bell: { under: "/v1/admin/", who: "/v1/admin/operator" },
  till: { under: "/v1/", who: "/v1/me" },
  mast: { under: "/v1/", who: "/v1/me" },
  beacon: { under: "/v1/admin/", who: "/v1/admin/operator" },
  crate: { under: "/v1/admin/", who: "/v1/admin/operator" },
  murmur: { under: "/v1/admin/", who: "/v1/admin/operator" },
  lark: { under: "/v1/admin/", who: "/v1/admin/operator" },
  parley: { under: "/v1/admin/", who: "/v1/admin/operator" },
  quay: { under: "/v1/", who: "/v1/me" },
  weir: { under: "/weir/v1/", who: "/weir/v1/me" },
  coffer: { under: "/v1/", who: "/v1/me", apart: true },
  fleet: { under: "/api/", who: "/api/info" },
  berth: { under: "/v1/", who: "/v1/console/me" },
  atoll: { under: "/v1/", who: "/v1/leases" },
  isle: { under: "/v1/leases", who: "/v1/leases" },
  crew: { under: "/api/crew", who: "/api/crew" },
  tide: { under: "/api/tide", who: "/api/tide" },
  tug: { under: "/api/tug", who: "/api/tug" },
  pier: { under: "/v1/admin/status", who: "/v1/admin/status" },
} as const;

export type Name = keyof typeof places;

export const names = Object.keys(places) as Name[];
