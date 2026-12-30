import path from "node:path";

import { type Connect, type Plugin, runnerImport } from "vite";

import { passes } from "../deploy/dev-proxy.ts";
import type { OperatorConfig } from "../deploy/operator-config.js";
import { type Name, places } from "../src/places.ts";
import { cofferConsole, internalLab } from "./app-ids.ts";
import { beacon } from "./beacon.ts";
import { berth } from "./berth.ts";
import { fleet } from "./fleet.ts";
import { sandbox } from "./sandbox.ts";
import { pier } from "./pier.ts";
import { parley } from "./parley.ts";
import { scheduler } from "./scheduler.ts";
import { tug } from "./tug.ts";

// mock serves deck over made-up data: config.json, a ward that lets everyone
// in at once, and each service's API from the look/mock.ts of its console.
// ward's has what ward tells anyone of its apps, too.
//
// The cookie "look" shows other states. One for all services is empty, error,
// slow, viewer or denied; one for a single service names it first, as in
// till-error. "apart" gives till an app of its own in ward, as coffer always
// has: its mock is the ward of that app, which has organizations. An operator
// denied by all has no service left, not even that one.

type Handle = Connect.NextHandleFunction;

// Apart is the ward of a service whose operators sign in to an app of its own.
interface Apart {
  client: string;
  token: (issuer: string, form: URLSearchParams, nonce: string | undefined, first: string) => unknown;
  organizations: () => unknown;
}

// buyer is the one user of the made-up ward whom the others know something of.
const buyer = "01a2a202-8db2-72e1-b280-002527dc3780";

// The consoles whose mocks answer here, and what each calls the people of the
// made-up ward: its names stand on the right. All of them know its apps.
const consoles: { name: Name; called?: Record<string, string> }[] = [
  { name: "ward" },
  { name: "bell" },
  { name: "till", called: { [buyer]: "customer-1047" } },
  { name: "mast" },
  { name: "crate" },
  { name: "murmur" },
  { name: "lark" },
  { name: "quay" },
  { name: "weir" },
  { name: "coffer" },
];

// translated lets a service's mock keep its own names for things: they are
// changed on the way in and out.
function translated(handle: Handle, called: Record<string, string>): Handle {
  const swap = (text: string, pairs: [string, string][]) => pairs.reduce((s, [from, to]) => s.replaceAll(from, to), text);
  const pairs = Object.entries(called);
  return (req, res, next) => {
    req.url = swap(req.url ?? "/", pairs);
    const end = res.end.bind(res) as (body?: unknown) => typeof res;
    res.end = ((body?: unknown) => end(typeof body === "string" ? swap(body, pairs.map(([a, b]) => [b, a])) : body)) as typeof res.end;
    handle(req, res, next);
  };
}

// refusedByProxy tells whether deck's proxy would refuse a call to a service,
// whose address names a state here (look-empty) that no real one has. The files
// that crate and lark show (look-files) are the storage's, not behind the proxy.
export function refusedByProxy(method = "GET", url = ""): boolean {
  const [, name, rest] = /^\/api\/([a-z]+)(?:\/look-(?!files\/)\w+)?(\/.*)$/.exec(url) ?? [];
  return !!name && name in places && !rest.startsWith("/look-files/") && !passes(name as Name, method, `/api/${name}${rest}`);
}

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");

export async function mock(config?: () => OperatorConfig | undefined): Promise<Plugin> {
  const apis = new Map<string, Handle>();
  const aparts = new Map<string, Apart>();
  let open: Handle | undefined;
  let hasWardApp: ((id: string) => boolean) | undefined;
  for (const { name, called = {} } of consoles) {
    const { module } = await runnerImport<{ api: Handle; open?: Handle; ward?: Apart; hasWardApp?: (id: string) => boolean; apiWithWard?: (has: (id: string) => boolean) => Handle }>(path.join(import.meta.dirname, `../modules/${name}/look/mock.ts`));
    apis.set(name, translated(module.apiWithWard && hasWardApp ? module.apiWithWard(hasWardApp) : module.api, called));
    if (name === "ward") { open = module.open; hasWardApp = module.hasWardApp; }
    else if (module.ward) aparts.set(name, module.ward);
  }
  apis.set("beacon", beacon());
  apis.set("parley", parley());
  apis.set("pier", pier());
  apis.set("fleet", fleet());
  apis.set("berth", berth());
  const boxes = sandbox();
  const jobs = scheduler();
  const operations = new Map<string, Handle>([["atoll", boxes], ["isle", boxes], ["crew", jobs], ["tide", jobs], ["tug", tug()]]);
  for (const [name, handler] of operations) apis.set(name, handler);
  const handle: Handle = async (req, res, next) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    const json = (v: unknown) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(v));
    };
    const [, only, state] = /(?:^|; )look=(?:([a-z]+)-)?(\w+)/.exec(req.headers.cookie ?? "") ?? [];
    let settings: OperatorConfig | undefined;
    if (url.pathname === "/config.json" || url.pathname.startsWith("/api/")) {
      try { settings = config?.(); }
      catch (error) { res.statusCode = 500; return json({ message: (error as Error).message }); }
    }
    const selected = settings?.services;
    if (url.pathname === "/config.json") {
      res.setHeader("Cache-Control", "no-store");
      // The API's requests carry no cookies: the state goes in their address.
      const at = (name: string) => `/api/${name}/${state && state !== "apart" && (!only || only === name) ? `look-${state}/` : ""}`;
      const services = Object.fromEntries([...apis.keys()].filter((name) => (!selected || Object.hasOwn(selected, name)) && (only || state !== "denied" || !aparts.has(name))).map((name) => [name, { server: at(name), ...(aparts.has(name) ? { client_id: aparts.get(name)!.client } : state === "apart" && name === "till" ? { client_id: "look-till" } : state === "separate" && name === "berth" ? { client_id: "look-berth" } : {}) }]));
      // Ward still lists Coffer's registration when the preview disables its service.
      const extraIDs = settings?.internal_app_ids ?? [internalLab];
      const internal_app_ids = Object.hasOwn(services, "coffer") ? extraIDs : [...new Set([...extraIDs, cofferConsole])];
      return json({ issuer: url.origin, client_id: "look", internal_app_ids, services });
    }
    const there = (p: string) => `${url.origin}/oauth2/${p}`;
    if (url.pathname === "/.well-known/openid-configuration") return json({ issuer: url.origin, authorization_endpoint: there("authorize"), token_endpoint: there("token"), end_session_endpoint: there("logout") });
    if (url.pathname === "/oauth2/token") {
      let form = "";
      for await (const chunk of req) form += chunk;
      const asked = new URLSearchParams(form);
      // The nonce comes back in the code.
      const nonce = Buffer.from(asked.get("code") ?? "", "base64url").toString();
      const apart = [...aparts.values()].find((a) => a.client === asked.get("client_id"));
      // Its sessions begin outside of any organization.
      if (apart) return json(apart.token(url.origin, asked, nonce, "look."));
      const claims = { iss: url.origin, aud: asked.get("client_id"), nonce, sub: "look", name: "林夏", email: "linxia@example.com", exp: Math.floor(Date.now() / 1000) + 86_400 };
      return json({ access_token: asked.get("client_id") === "look-berth" ? "look-berth" : "look", token_type: "Bearer", expires_in: 86_400, id_token: `${b64({ alg: "none" })}.${b64(claims)}.` });
    }
    if (url.pathname === "/v1/me/organizations") return json([...aparts.values()].find((a) => a.client === req.headers["x-ward-app"])?.organizations() ?? {});
    if (url.pathname.startsWith("/oauth2/apps") && open) return open(req, res, next);
    if (url.pathname.startsWith("/oauth2/")) {
      const to = new URL(url.searchParams.get("redirect_uri") ?? url.searchParams.get("post_logout_redirect_uri") ?? "/", url.origin);
      if (url.searchParams.has("nonce")) to.searchParams.set("code", Buffer.from(url.searchParams.get("nonce")!).toString("base64url"));
      if (url.searchParams.has("state")) to.searchParams.set("state", url.searchParams.get("state")!);
      return void res.writeHead(302, { Location: to.href }).end();
    }
    const [, name] = /^\/api\/([a-z]+)\//.exec(url.pathname) ?? [];
    if (name && selected && !Object.hasOwn(selected, name)) { res.statusCode = 404; return json({ message: "Service is disabled" }); }
    const api = name && apis.get(name);
    if (!api) return next();
    // What the image would not pass on fails here too.
    if (refusedByProxy(req.method, req.url)) { res.statusCode = 404; return json({ message: `Deck's proxy does not pass on ${req.method} ${req.url} (deploy/)` }); }
    req.url = `${url.pathname.slice(`/api/${name}`.length)}${url.search}`;
    if (operations.has(name)) {
      if (req.headers.authorization !== "Bearer look") return void res.writeHead(401).end();
      if (req.url.startsWith("/look-denied/")) return void res.writeHead(403).end();
      if (req.url.startsWith("/look-error/")) return void res.writeHead(503).end();
      if (req.url.startsWith("/look-slow/")) return;
      req.url = req.url.replace(/^\/look-(?!empty\/)\w+\//, "/");
    }
    api(req, res, next);
  };
  return {
    name: "deck-mock",
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
}
