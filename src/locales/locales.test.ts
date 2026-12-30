import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { showServiceCode } from "../lib/text.ts";
import { names } from "../places.ts";
import en from "./en.json" with { type: "json" };
import zh from "./zh.json" with { type: "json" };

const keys = (o: object, under = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [under + k] : keys(v as object, `${under}${k}.`)));

test("both languages say the same", () => assert.deepEqual(keys(zh).sort(), keys(en).sort()));

test("every service has a name and says what it is for", () => {
  for (const t of [en, zh]) for (const name of names) assert.ok(t.services[name].name && t.services[name].about, name);
});

test("Chinese variants hide service codes even before locale resolution", () => {
  for (const language of ["zh", "zh-CN", "zh-Hans"]) {
    assert.equal(showServiceCode({ language, resolvedLanguage: undefined }), false);
    assert.equal(showServiceCode({ language, resolvedLanguage: "zh" }), false);
  }
  assert.equal(showServiceCode({ language: "en-US", resolvedLanguage: "en" }), true);
});

function messages(data: Record<string, unknown>, prefix = ""): [string, string][] {
  return Object.entries(data).flatMap(([key, value]): [string, string][] => typeof value === "string"
    ? [[prefix + key, value]]
    : messages(value as Record<string, unknown>, prefix + key + "."));
}

test("Deck and each embedded console translate labels and preserve interpolation variables", () => {
  const root = new URL("../../", import.meta.url);
  const variables = (value: string) => [...new Set(value.match(/{{[^}]+}}/g))].sort();
  const codes = names.map((name) => name[0].toUpperCase() + name.slice(1));
  const untranslated = new RegExp("\\b(" + [...codes, "Agent", "Webhook", "AppID", "API", "ID", "SDK", "PID"].join("|") + ")\\b");
  for (const file of globSync(["src/locales/en.json", "console/src/locales/en.json", "modules/*/src/locales/en.json"], { cwd: root })) {
    const read = (path: string) => messages(JSON.parse(readFileSync(new URL(path, root), "utf8")));
    const chinese = new Map(read(file.replace("en.json", "zh.json")));
    for (const [key, source] of read(file)) {
      const value = chinese.get(key);
      const label = file + " " + key;
      assert.ok(value !== undefined, label);
      // Chinese always uses the other form. English singulars can omit the count.
      if (!key.endsWith("_one")) assert.deepEqual(variables(value), variables(source), label);
      assert.doesNotMatch(value.replace(/{{[^}]+}}/g, ""), untranslated, label);
    }
  }
});
