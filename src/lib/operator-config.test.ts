import assert from "node:assert/strict";
import { test } from "node:test";
import operatorConfig from "../../deploy/operator-config.js";
import { publicConfig } from "../../deploy/local-config.ts";
import { names } from "../places.ts";
import { readConfig } from "./config.ts";

const auth = { issuer: "https://auth.example.com", client_id: "deck" };

test("extra internal app IDs reach the browser through the operator file", () => {
  const base = { ...auth, services: { till: { upstream: "http://backend" } } };
  for (const internal_app_ids of [undefined, [], ["staff-ops", "review.tools"]]) {
    const config = publicConfig(operatorConfig({ ...base, internal_app_ids }, names, false));
    assert.deepEqual(readConfig(JSON.parse(JSON.stringify(config)), auth.issuer)?.internal_app_ids, internal_app_ids);
  }
  for (const internal_app_ids of [null, "staff", [null], [""], [2], ["two ids"], ["id\n"]]) {
    assert.throws(() => operatorConfig({ ...base, internal_app_ids }, names, false), /internal_app_ids/);
    assert.equal(readConfig({ ...auth, services: { till: { server: "/api/till/" } }, internal_app_ids }, auth.issuer), null);
  }
});

test("the operator file exposes only selected services and browser routes", () => {
  const services = {
    till: { upstream: "http://internal:8081/base" },
    pier: { upstream: "http://pier.private:9901", client_id: "pier-operators" },
    weir: { upstream: "http://secret-host:80", client_id: "models", public_url: "https://models.example.org" },
  };
  const config = publicConfig(operatorConfig({ ...auth, services }, names, false));
  assert.deepEqual(JSON.parse(JSON.stringify(config)), {
    ...auth,
    services: { till: { server: "/api/till/" }, pier: { server: "/api/pier/", client_id: "pier-operators" }, weir: { server: "/api/weir/", client_id: "models", public_url: "https://models.example.org" } },
  });
  assert.ok(operatorConfig({ services: { till: {} } }, names, true));
  assert.throws(() => operatorConfig({ services: { till: {} } }, names, false));
});

test("how upstreams prove who they are stays in the operator file", () => {
  const cfg = { ...auth, upstream_ca_file: "/etc/deck/ca.pem", services: { till: { upstream: "https://10.0.0.7:8443", tls_name: "till.internal" } } };
  assert.deepEqual(JSON.parse(JSON.stringify(publicConfig(operatorConfig(cfg, names, false)))), { ...auth, services: { till: { server: "/api/till/" } } });
  for (const upstream_ca_file of ["", "ca.pem", "/etc/ca.pem;x", "/a b"]) assert.throws(() => operatorConfig({ ...cfg, upstream_ca_file }, names, false), /upstream_ca_file/);
  for (const tls_name of ["", "https://till", "till;x", "a b"]) assert.throws(() => operatorConfig({ ...cfg, services: { till: { upstream: "https://a", tls_name } } }, names, false), /tls_name/);
});

test("mistyped fields, invalid addresses and unconfigured services fail explicitly", () => {
  for (const services of [
    {},
    [],
    { typo: {} },
    { till: { server: "http://backend" } },
    { till: {} },
    { till: { upstream: "http://host\nnext" } },
    { crate: { upstream: "http://host", file_origins: ["https://host/path"] } },
  ]) {
    assert.throws(() => operatorConfig({ ...auth, services }, names, false), /deck.json/);
  }
});
