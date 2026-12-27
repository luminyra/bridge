import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { names, places } from "../places.ts";
import { readConfig } from "./config.ts";

const base = "https://deck.example.com/";
const ward = { issuer: "https://auth.example.com", client_id: "app" };

test("only Weir takes a public HTTPS base separate from its admin API", () => {
  const service = { server: "/api/weir/", public_url: "https://models.example.com:8443/relay" };
  const cfg = readConfig({ ...ward, services: { weir: service, bell: service } }, base);
  assert.equal(cfg?.services.weir?.public_url, "https://models.example.com:8443/relay/");
  assert.equal(cfg?.services.weir?.server, "https://deck.example.com/api/weir/");
  assert.equal(cfg?.services.bell?.public_url, undefined);
  for (const public_url of ["/api/weir", "http://gateway.test", "https://user@gateway.test", "https://gateway.test:65536", "https://gateway.test/a;b", "https://gateway.test/?key=x", "https://gateway.test/#x"]) {
    assert.equal(readConfig({ ...ward, services: { weir: { ...service, public_url } } }, base)?.services.weir?.public_url, undefined);
  }
});

test("servers are of deck's own origin unless they say another", () => {
  const cfg = readConfig({ ...ward, services: { till: { server: "/api/till/" }, bell: { server: "https://bell.example.com/console" } } }, base);
  assert.deepEqual(cfg?.services, { till: { server: "https://deck.example.com/api/till/" }, bell: { server: "https://bell.example.com/console/" } });
});

test("only an app other than deck's is a sign-in of its own", () => {
  const cfg = readConfig({ ...ward, services: { till: { server: "/t", client_id: "app" }, coffer: { server: "/c", client_id: "machines" } } }, base);
  assert.equal(cfg?.services.till?.client_id, undefined);
  assert.equal(cfg?.services.coffer?.client_id, "machines");
});

test("a service whose console switches the session has one of its own in deck's app too", () => {
  for (const coffer of [{ server: "/c" }, { server: "/c", client_id: "app" }]) assert.equal(readConfig({ ...ward, services: { coffer } }, base)?.services.coffer?.client_id, "app");
});

test("unknown services are left out, and a configuration without any is none", () => {
  assert.deepEqual(Object.keys(readConfig({ ...ward, services: { till: { server: "/t" }, later: { server: "/l" }, bell: {} } }, base)!.services), ["till"]);
  for (const json of [null, {}, ward, { ...ward, services: {} }, { ...ward, services: { later: { server: "/l" } } }, { issuer: "x", services: { till: { server: "/" } } }]) assert.equal(readConfig(json, base), null);
});

test("the image passes on the paths that deck calls, of the same services", () => {
  const script = readFileSync(new URL("../../deploy/services.envsh", import.meta.url), "utf8");
  const passed = [...script.matchAll(/^service (\w+) (\S+) (\w+)$/gm)].map(([, name, under, upper]) => [name, under, upper]);
  assert.deepEqual(passed, names.map((name) => [name, places[name].under, name.toUpperCase()]));
  for (const name of names) assert.ok(places[name].who.startsWith(places[name].under), name);
});
