import path from "node:path";

import { type Connect, type Plugin, runnerImport } from "vite";

import type { Name } from "../src/places.ts";
import { api as ward, buyer, open } from "./ward.ts";

// mock serves bridge over made-up data: config.json, a ward that lets everyone
// in at once, and each service's API from the look/mock.ts of its console.
//
// The cookie "look" shows other states. One for all services is empty, error,
// slow, viewer or denied; one for a single service names it first, as in
// till-error. "apart" gives till an app of its own in ward.

type Handle = Connect.NextHandleFunction;

// The consoles whose mocks answer here, and what each calls the people of the
// made-up ward: its names stand on the right. All of them know its apps.
const consoles: { name: Name; called: Record<string, string> }[] = [{ name: "till", called: { [buyer]: "customer-1047" } }];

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

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");

export async function mock(): Promise<Plugin> {
  const apis = new Map<string, Handle>([["ward", ward]]);
  for (const { name, called } of consoles) {
    // Vite reads the file, as Node strips no types under node_modules.
    const { module } = await runnerImport<{ api: Handle }>(path.join(import.meta.dirname, `../node_modules/${name}-console/look/mock.ts`));
    apis.set(name, translated(module.api, called));
  }
  const handle: Handle = async (req, res, next) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    const json = (v: unknown) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(v));
    };
    const [, only, state] = /(?:^|; )look=(?:([a-z]+)-)?(\w+)/.exec(req.headers.cookie ?? "") ?? [];
    if (url.pathname === "/config.json") {
      // The API's requests carry no cookies: the state goes in their address.
      const at = (name: string) => `/api/${name}/${state && state !== "apart" && (!only || only === name) ? `look-${state}/` : ""}`;
      const services = Object.fromEntries([...apis.keys()].map((name) => [name, { server: at(name), ...(state === "apart" && name === "till" ? { client_id: "look-till" } : {}) }]));
      return json({ issuer: url.origin, client_id: "look", services });
    }
    const there = (p: string) => `${url.origin}/oauth2/${p}`;
    if (url.pathname === "/.well-known/openid-configuration") return json({ issuer: url.origin, authorization_endpoint: there("authorize"), token_endpoint: there("token"), end_session_endpoint: there("logout") });
    if (url.pathname === "/oauth2/token") {
      let form = "";
      for await (const chunk of req) form += chunk;
      const asked = new URLSearchParams(form);
      // The nonce comes back in the code.
      const nonce = Buffer.from(asked.get("code") ?? "", "base64url").toString();
      const claims = { iss: url.origin, aud: asked.get("client_id"), nonce, sub: "look", name: "林夏", email: "linxia@example.com", exp: Math.floor(Date.now() / 1000) + 86_400 };
      return json({ access_token: "look", token_type: "Bearer", expires_in: 86_400, id_token: `${b64({ alg: "none" })}.${b64(claims)}.` });
    }
    if (url.pathname.startsWith("/oauth2/apps")) return open(req, res, next);
    if (url.pathname.startsWith("/oauth2/")) {
      const to = new URL(url.searchParams.get("redirect_uri") ?? url.searchParams.get("post_logout_redirect_uri") ?? "/", url.origin);
      if (url.searchParams.has("nonce")) to.searchParams.set("code", Buffer.from(url.searchParams.get("nonce")!).toString("base64url"));
      if (url.searchParams.has("state")) to.searchParams.set("state", url.searchParams.get("state")!);
      return void res.writeHead(302, { Location: to.href }).end();
    }
    const [, name] = /^\/api\/([a-z]+)\//.exec(url.pathname) ?? [];
    const api = name && apis.get(name);
    if (!api) return next();
    req.url = `${url.pathname.slice(`/api/${name}`.length)}${url.search}`;
    api(req, res, next);
  };
  return {
    name: "bridge-mock",
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
}
