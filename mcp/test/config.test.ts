import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { publicConfig } from "../../deploy/local-config.ts";
import operatorConfig from "../../deploy/operator-config.js";
import { names } from "../../src/places.ts";
import { readSettings } from "../src/config.ts";
import { catalogs, glossaries } from "../src/glossary.ts";
import { fakeService, fakeWard, startDeck } from "./fakes.ts";

const file = {
  issuer: "https://auth.example.com",
  client_id: "deck",
  mcp: { upstream: "http://deck-mcp:8090", public_url: "https://deck.example.com/mcp" },
  services: { till: { upstream: "http://till:8081/base/" }, fleet: { upstream: "http://fleet:8080" }, crew: { upstream: "http://fleet:8080/" }, coffer: { upstream: "https://coffer:8443", tls_name: "coffer.internal", client_id: "machines" }, pier: { upstream: "http://pier:9901", client_id: "deck" } },
};
const environment = {
  DECK_CONFIG: "/nonexistent/deck.json",
  WARD_ISSUER: "https://auth.example.com", DECK_APP: "deck", MCP_PUBLIC_URL: "https://deck.example.com/mcp",
  TILL_SERVER: "http://till:8081/base/", FLEET_SERVER: "http://fleet:8080", CREW_SERVER: "http://fleet:8080/", COFFER_SERVER: "https://coffer:8443", COFFER_TLS_NAME: "coffer.internal", COFFER_APP: "machines", PIER_SERVER: "http://pier:9901", PIER_APP: "deck", BELL_SERVER: "",
};

test("the operator file and the environment say the same, and the file goes first", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "deck-mcp-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "deck.json");
  await writeFile(path, JSON.stringify(file));
  const settings = readSettings({ DECK_CONFIG: path, BELL_SERVER: "http://ignored" });
  assert.deepEqual(settings, readSettings(environment));
  assert.deepEqual(settings.endpoints.map(({ path, url, metadata, audience, services }) => [path, url, metadata, audience, services]), [
    ["/mcp", "https://deck.example.com/mcp", "https://deck.example.com/.well-known/oauth-protected-resource/mcp", "deck", ["till", "fleet", "crew", "pier"]],
    ["/mcp/coffer", "https://deck.example.com/mcp/coffer", "https://deck.example.com/.well-known/oauth-protected-resource/mcp/coffer", "machines", ["coffer"]],
  ]);
  assert.deepEqual(settings.endpoints[0].upstreams.map(({ base, services }) => [base, services]), [["http://till:8081/base", ["till"]], ["http://fleet:8080", ["fleet", "crew"]], ["http://pier:9901", ["pier"]]]);
});

test("a setting that is missing or wrong is refused, and none of it reaches the browser", () => {
  for (const broken of [{ MCP_PUBLIC_URL: "" }, { MCP_PUBLIC_URL: "https://deck.example.com" }, { MCP_PUBLIC_URL: "deck.example.com/mcp" }, { MCP_PUBLIC_URL: "https://deck.example.com/../mcp" }, { WARD_ISSUER: "" }, { DECK_APP: "" }, { TILL_SERVER: "till:8081" }]) {
    assert.throws(() => readSettings({ ...environment, ...broken }), /^Error: The environment/, JSON.stringify(broken));
  }
  for (const mcp of [{}, { upstream: "http://deck-mcp:8090" }, { ...file.mcp, upstream: "http://deck-mcp/path" }, { ...file.mcp, token: "x" }, "http://deck-mcp"]) assert.throws(() => operatorConfig({ ...file, mcp }, names, false), /deck\.json: mcp/);
  assert.doesNotMatch(JSON.stringify(publicConfig(operatorConfig(file, names, false))), /mcp/);
});

test("the glossary has the catalogs of all modules", () => {
  const modules = new URL("../../modules/", import.meta.url);
  const translated = readdirSync(modules).filter((name) => existsSync(new URL(`${name}/src/locales/zh.json`, modules)));
  assert.deepEqual(Object.keys(catalogs).sort(), translated.sort());
  assert.ok(glossaries.till.get("退款")?.has("refund"));
});

test("a service over https must prove who it is", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "deck-mcp-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const [key, ca] = [join(dir, "key.pem"), join(dir, "ca.pem")];
  execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=till.internal", "-addext", "subjectAltName=DNS:till.internal", "-keyout", key, "-out", ca], { stdio: "pipe" });
  const ward = await fakeWard(t);
  const till = await fakeService(t, [{ name: "list_payments", annotations: { readOnlyHint: true } }], { server: (listener) => createServer({ key: readFileSync(key), cert: readFileSync(ca) }, listener) });
  const reason = async (tls_name: string | undefined, upstream_ca_file: string | undefined) => {
    const deck = await startDeck(t, ward.issuer, { till: { upstream: till.base, tls_name } }, { upstream_ca_file });
    const { call } = await deck.connect(await ward.token());
    return (await call("whoami")).value.services[0].reason;
  };
  assert.match(await reason("till.internal", undefined), /DEPTH_ZERO_SELF_SIGNED_CERT/);
  assert.match(await reason(undefined, ca), /ERR_TLS_CERT_ALTNAME_INVALID/);
  assert.match(await reason("other.internal", ca), /ERR_TLS_CERT_ALTNAME_INVALID/);
  assert.equal(till.seen.length, 0);
  assert.equal(await reason("till.internal", ca), undefined);
  assert.ok(till.seen.length > 0);
});
