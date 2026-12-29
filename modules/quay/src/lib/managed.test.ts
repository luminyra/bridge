import assert from "node:assert/strict";
import { test } from "node:test";

import { platformValues, policyPatch, policyValues, setPatch, setValues, siteValues } from "./managed.ts";
import { applyPatch } from "./spec.ts";
import { specToTOML, tomlToSpec } from "./toml.ts";

test("platform keys stay literal, including dots, through edits and TOML", () => {
  const spec = { name: "mobile", platforms: { "ios.beta": { minimum: "1", recommended: "2", extra: true }, web: { minimum: "0" } } };
  const v = policyValues(spec);
  v.platforms.pop();
  v.platforms[0].recommended = "";
  v.platforms.push(platformValues("android", { minimum: "2.1" }));
  const saved = applyPatch(spec, policyPatch(v, spec));
  assert.deepEqual(tomlToSpec(specToTOML(saved)), { name: "mobile", platforms: { "ios.beta": { minimum: "1", extra: true }, android: { minimum: "2.1" } } });
});

test("moving rules with the same host keeps response headers, limits and rewrites on the right rule", () => {
  const spec = { name: "edge", max_body_bytes: 512, sites: [
    { host: "example.org", action: "deny", path: "^/admin", status: 403, headers: { "X-Rule": "deny" } },
    { host: "example.org", action: "gateway", prefix: "/api", target: "internal", max_body_bytes: 256 },
  ] };
  const values = setValues(spec);
  values.sites.reverse();
  values.sites.push(siteValues());
  assert.deepEqual(applyPatch(spec, setPatch(values, spec)), { ...spec, sites: [spec.sites[1], spec.sites[0], { action: "deny" }] });
});

test("switching from a redirect to the gateway never uses the redirect URL as the host", () => {
  const spec = { name: "edge", sites: [{ action: "redirect", target: "https://example.org", status: 308, append_path: true, strip: "/old", trim_slash: true, drop_query: true }] };
  const values = setValues(spec);
  assert.deepEqual(setPatch(values, spec).sites, spec.sites);
  values.sites[0].action = "gateway";
  assert.deepEqual(setPatch(values, spec).sites, [{ action: "gateway" }]);
});
