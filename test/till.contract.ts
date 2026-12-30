import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { digits } from "../modules/till/src/lib/money.ts";

test("Deck and Till use the same minor units for every currency", () => {
  const source = new URL("../../till/internal/application/payments/appstore/money.go", import.meta.url);
  const go = readFileSync(source, "utf8");
  function currencies(name: string) {
    const list = new RegExp(name + "\\s*=\\s*\\[\\]string\\{([^}]+)\\}").exec(go);
    assert.ok(list, "Missing Till currency list " + name);
    const codes = new Set([...list[1].matchAll(/"([A-Z]{3})"/g)].map((match) => match[1]));
    assert.ok(codes.size, "Empty Till currency list " + name);
    return codes;
  }

  const zero = currencies("zeroDecimal");
  const three = currencies("threeDecimal");
  for (const code of new Set([...Intl.supportedValuesOf("currency"), "STD", ...zero, ...three])) {
    assert.equal(digits(code), zero.has(code) ? 0 : three.has(code) ? 3 : 2, code);
  }
});
