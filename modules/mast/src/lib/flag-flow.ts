import { pieces } from "@luminyra/console/lib/marks";

import { type Doc, type Flag, listConditions, type Rule, sameFlag, tidyFlag, variantsOf } from "./doc.ts";

// How a flag answers, read from its document for the flow graphs: the ways a
// caller may go, one for each rule and one for whoever no rule takes, with
// who goes it and what it returns. `pnpm test` covers it.

// codeDefault stands for the value the caller's own code falls back on, which
// mast does not know.
export const codeDefault = Symbol("code default");
export type Value = unknown;

export interface Share {
  variant: string;
  value: Value;
  // share is how much of the way's callers get it, from 0 to 1.
  share: number;
}

export interface Way {
  // id is the rule's, or "" for whoever no rule takes.
  id: string;
  rule?: Rule;
  // percent is how much of its audience the way takes, from 0 to 100, or
  // undefined where that depends on who calls.
  percent?: number;
  shares: Share[];
  // idle says why nobody goes this way now: an earlier rule takes everyone,
  // it lets nobody in, or the flag's rules are not in effect.
  idle?: "shadowed" | "closed" | "inactive";
}

export const conditional = (r: Rule) => !!r.version || listConditions.some((c) => r[c]?.length) || Object.keys(r.attributes ?? {}).length > 0;

// inEffect says whether a flag's rules apply at a moment.
export const inEffect = (f: Flag, now = Date.now()) => (!f.after || now >= Date.parse(f.after)) && (!f.before || now < Date.parse(f.before));

function sharesOf(flag: Flag, r: Rule): Share[] {
  const values = variantsOf(flag);
  const all = r.split?.reduce((n, w) => n + w.weight, 0) ?? 0;
  if (!r.split?.length || all <= 0) return [{ variant: r.serve ?? "", value: values[r.serve ?? ""], share: 1 }];
  return r.split.filter((w) => w.weight > 0).map((w) => ({ variant: w.variant, value: values[w.variant], share: w.weight / all }));
}

// waysOf lists the ways through a flag in the order they are tried. A caller
// has one bucket in all of a flag's rules, so a later rule for everyone takes
// only what reaches past an earlier one.
export function waysOf(flag: Flag, now = Date.now()): Way[] {
  if (flag.killed) return [{ id: "", percent: 100, shares: [{ variant: "", value: codeDefault, share: 1 }] }];
  const active = inEffect(flag, now);
  let taken = 0;
  let certain = true;
  const ways = (flag.rules ?? []).map((rule): Way => {
    const percent = rule.percent ?? 100;
    const idle = !active ? "inactive" : taken >= 100 ? "shadowed" : percent <= 0 ? "closed" : undefined;
    if (active && !idle) {
      if (conditional(rule)) certain = false;
      else taken = Math.max(taken, percent);
    }
    return { id: rule.id, rule, percent, shares: sharesOf(flag, rule), idle };
  });
  if (taken < 100) ways.push({ id: "", percent: certain && !flag.requires?.length ? 100 - taken : undefined, shares: defaultShares(flag) });
  return ways;
}

const defaultShares = (flag: Flag): Share[] => [{ variant: flag.default, value: variantsOf(flag)[flag.default], share: 1 }];

// leaks says that some callers may get the default although a rule for everyone
// comes before it: while a prerequisite is not met, once the flag's time is
// over, or, of a rollout or a split, those without the attribute that decides
// their bucket.
const leaks = (flag: Flag) => !!flag.requires?.length || !!flag.before || !flag.rules?.some((r) => !conditional(r) && r.percent === undefined && !r.split?.length);

// valueText writes a value as one short line, in which characters that do not
// show are named.
export function valueText(v: Value): string {
  const text = typeof v === "string" ? v || '""' : (JSON.stringify(v) ?? "—");
  return pieces(text).map((p) => (p.code ? `[${p.code}]` : p.text)).join("");
}
export const valueKey = (v: Value): string => (v === codeDefault ? "code" : `json:${JSON.stringify(v) ?? ""}`);

// valueSlots gives every value of some documents its chart color: true has
// the first, false and the code's default are gray, and the others take the
// next in the order of their text, those past the palette gray as well. It is
// read from whole documents, so that a filter or another page repaints none.
export function valueSlots(...docs: Doc[]): Map<string, number> {
  const out = new Map<string, number>([["code", -1], [valueKey(false), -1], [valueKey(true), 0]]);
  const rest = new Set(docs.flatMap((d) => Object.values(d.flags)).flatMap((f) => Object.values(variantsOf(f)).map(valueKey)));
  let next = 1;
  for (const k of [...rest].sort()) if (!out.has(k)) out.set(k, next < 6 ? next++ : -1);
  return out;
}

// Outcome is what a group of callers gets from one version of a flag:
// nothing of its own where the flag has no such rule.
export interface Outcome {
  percent?: number;
  shares: Share[];
  // absent says the version has no rule for this group: later ways take it.
  absent?: boolean;
  idle?: Way["idle"];
}

export interface Shift {
  id: string;
  // rule is the later version's, or the earlier one's when it is gone.
  rule?: Rule;
  // asked says the rule asks for other callers than it did.
  asked: boolean;
  before: Outcome;
  after: Outcome;
  changed: boolean;
}

export interface FlagShift {
  key: string;
  shifts: Shift[];
  // reordered says the rules are tried in another order.
  reordered: boolean;
  // note says what else changed that the shifts do not tell: the type, the order
  // of the rules, settings that move callers about, or, where no shift is
  // changed, anything else.
  note?: "retyped" | "reordered" | "moved" | "other";
  // silent says that the flag changed in its description alone.
  silent: boolean;
}

const fallback: Outcome = { percent: 100, shares: [{ variant: "", value: codeDefault, share: 1 }] };

const asks = (r?: Rule) => (r ? JSON.stringify(tidyFlag({ default: "", rules: [{ ...r, percent: undefined, serve: undefined, split: undefined }] }).rules) : "");
// The order of the shares counts: it decides which callers get which.
const plain = (o: Outcome) => JSON.stringify([o.percent ?? null, o.shares.map((s) => [valueKey(s.value), Math.round(s.share * 1e6)]), !!o.absent, o.idle ?? ""]);

// What else decides who gets what: a change to one of these moves callers
// about even where each way looks the same.
const deciding = ["salt", "bucket_by", "requires", "after", "before", "server_only"] as const;

// shiftOf compares two versions of a flag way by way. A flag that is not
// there, or is killed, answers everybody with the code's own default.
export function shiftOf(key: string, before: Flag | undefined, after: Flag | undefined, now = Date.now()): FlagShift {
  const redefault = !!before && !!after && plain({ shares: defaultShares(before) }) !== plain({ shares: defaultShares(after) });
  const waysIn = (flag?: Flag): Way[] | undefined => {
    if (!flag || flag.killed) return undefined;
    const ways = waysOf(flag, now);
    // Another default is seen by those too who get it past a rule for everyone.
    return redefault && leaks(flag) && ways.every((w) => w.id) ? [...ways, { id: "", shares: defaultShares(flag) }] : ways;
  };
  const was = waysIn(before);
  const will = waysIn(after);
  const ids = (ways?: Way[]) => (ways ?? []).map((w) => w.id);
  const order = [...ids(will).filter(Boolean), ...ids(was).filter((id) => id && !ids(will).includes(id)), ""];
  const at = (ways: Way[] | undefined, id: string): Outcome => {
    if (!ways) return fallback;
    const w = ways.find((x) => x.id === id);
    return w ? { percent: w.percent, shares: w.shares, idle: w.idle } : { shares: [], absent: true };
  };
  const shifts = order.map((id): Shift => {
    const old = was?.find((w) => w.id === id)?.rule;
    const next = will?.find((w) => w.id === id)?.rule;
    const b = at(was, id);
    const a = at(will, id);
    const asked = !!old && !!next && asks(old) !== asks(next);
    return { id, rule: next ?? old, asked, before: b, after: a, changed: asked || plain(b) !== plain(a) };
  }).filter((s) => !(s.before.absent && s.after.absent));
  const common = (ways?: Way[], others?: Way[]) => ids(ways).filter((id) => id && ids(others).includes(id)).join("\n");
  const reordered = common(was, will) !== common(will, was);
  const moved = deciding.some((k) => JSON.stringify(before?.[k] ?? null) !== JSON.stringify(after?.[k] ?? null));
  const both = !!before && !!after;
  const retyped = both && (before.type ?? "bool") !== (after.type ?? "bool");
  const note = retyped ? "retyped" : reordered ? "reordered" : both && moved ? "moved" : shifts.every((s) => !s.changed) ? "other" : undefined;
  return { key, shifts, reordered, note, silent: both && !sameFlag(before, after) && sameFlag({ ...before, description: undefined }, { ...after, description: undefined }) };
}

export const shiftsOf = (before: Doc, after: Doc, keys: string[]): FlagShift[] => keys.map((k) => shiftOf(k, before.flags[k], after.flags[k]));

// setPercent is doc with one rule of a flag let in by another percentage; all
// of them when it is 100, which is written by leaving it out. Without such a rule
// it is doc itself.
export function setPercent(doc: Doc, key: string, rule: string, percent: number): Doc {
  const flag = doc.flags[key];
  if (!flag?.rules?.some((r) => r.id === rule)) return doc;
  const rules = flag.rules.map((r) => {
    if (r.id !== rule) return r;
    const { percent: _, ...rest } = r;
    return percent >= 100 ? rest : { ...rest, percent };
  });
  return { flags: { ...doc.flags, [key]: { ...flag, rules } } };
}
