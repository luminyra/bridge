import { type Doc, type Flag, type FlagType, variantsOf } from "./doc.ts";
import { goodValue, readValue, writeValue } from "./flag-form.ts";

// A parameter is a flag that answers everybody alike, such as a limit or a
// switch: it is edited as the one value it has, without its variants. These
// are the pure functions over them, which `pnpm test` covers.

export interface Parameter {
  type: Exclude<FlagType, "json">;
  // value is what it answers, as text: see writeValue.
  value: string;
}

// parameterOf is flag as a parameter, or undefined when it is none: a boolean
// with its two values, or one value of text or a number, and nothing that picks
// another or none for somebody.
export function parameterOf(flag: Flag | undefined): Parameter | undefined {
  if (!flag || flag.rules?.length || flag.requires?.length || flag.after || flag.before) return undefined;
  const type = flag.type ?? "bool";
  if (type === "json") return undefined;
  const variants = variantsOf(flag);
  const values = Object.values(variants);
  if (!Object.hasOwn(variants, flag.default)) return undefined;
  if (type === "bool" ? values.length !== 2 || !values.includes(true) || !values.includes(false) : values.length !== 1) return undefined;
  if (typeof values[0] !== (type === "bool" ? "boolean" : type === "string" ? "string" : "number")) return undefined;
  return { type, value: writeValue(type, variants[flag.default]) };
}

// goodParameter says whether text is a value of the type. An integer is written
// in digits alone: 1.0 and 1e3 are integers to JSON, and 9007199254740991.4
// would be rounded to one.
export const goodParameter = (type: Parameter["type"], text: string) => goodValue(type, text) && (type !== "int" || /^-?\d+$/.test(text.trim()));

// withValue is flag, a parameter, answering text. All else in it stays.
export function withValue(flag: Flag, text: string): Flag {
  const type = flag.type ?? "bool";
  const value = readValue(type, text);
  const variants = variantsOf(flag);
  if (type === "bool") return { ...flag, default: Object.keys(variants).find((name) => variants[name] === value)! };
  return { ...flag, variants: { [flag.default]: value } };
}

// Edit is what somebody typed for a parameter, and the value that the page
// showed them for it.
export interface Edit {
  text: string;
  seen: string;
}

// setParameters puts edits into doc. moved are those that are no longer as they
// were seen, or cannot be set anymore; with any, nothing is to be saved.
export function setParameters(doc: Doc, edits: Record<string, Edit>): { doc: Doc; moved: string[] } {
  const flags = { ...doc.flags };
  const moved: string[] = [];
  for (const [key, { text, seen }] of Object.entries(edits)) {
    const flag = Object.hasOwn(flags, key) ? flags[key] : undefined;
    if (!flag || flag.killed || parameterOf(flag)?.value !== seen) moved.push(key);
    else flags[key] = withValue(flag, text);
  }
  return { doc: { flags }, moved };
}

// The parts of a key are divided by dots or colons where it has any, or else by
// underscores, or else by dashes.
function partsOf(key: string): { parts: string[]; starts: string[] } {
  const divider = [/[.:]/g, /_/g, /-/g].find((d) => key.search(d) >= 0);
  const ends = divider ? [...key.matchAll(divider)].map((m) => m.index) : [];
  return { parts: ends.length ? key.split(divider!) : [key], starts: ends.map((i) => key.slice(0, i + 1)) };
}

export interface Group<T> {
  // prefix is what the keys begin with, "" for those that share nothing.
  prefix: string;
  items: T[];
}

// groupByPrefix puts together what has the first two parts of its key in common
// with another, or else the first. What is left comes last.
export function groupByPrefix<T extends { key: string }>(items: T[]): Group<T>[] {
  const groups = new Map<string, T[]>();
  let left = [...items].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  for (const depth of [2, 1]) {
    const by = new Map<string, T[]>();
    for (const item of left) {
      const { parts, starts } = partsOf(item.key);
      // The last part is the item's own name.
      if (parts.length > depth) by.set(starts[depth - 1], [...(by.get(starts[depth - 1]) ?? []), item]);
    }
    const found = new Set<T>();
    for (const [prefix, members] of by) {
      if (members.length < 2) continue;
      groups.set(prefix, members);
      for (const m of members) found.add(m);
    }
    left = left.filter((item) => !found.has(item));
  }
  const out = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([prefix, members]) => ({ prefix, items: members }));
  return left.length ? [...out, { prefix: "", items: left }] : out;
}

// matches says whether what is looked for is in a parameter's key or
// description.
export const matches = (looked: string, key: string, description = "") => `${key} ${description}`.toLowerCase().includes(looked.trim().toLowerCase());
