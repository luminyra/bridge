import assert from "node:assert/strict";
import { test } from "node:test";

import { names } from "../places.ts";
import en from "./en.json" with { type: "json" };
import zh from "./zh.json" with { type: "json" };

const keys = (o: object, under = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [under + k] : keys(v as object, `${under}${k}.`)));

test("both languages say the same", () => assert.deepEqual(keys(zh).sort(), keys(en).sort()));

test("every service has a name and says what it is for", () => {
  for (const t of [en, zh]) for (const name of names) assert.ok(t.services[name].name && t.services[name].about, name);
});
