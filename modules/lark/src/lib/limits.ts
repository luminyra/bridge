import type { AppRules, Rate, UserLimits } from "./api.ts";
import type { Group, Mistake, Mistakes } from "./rules.ts";
import { secondsOf, type Span, spanOf } from "./span.ts";

// How much one person does in an app. Each limit is the one of lark's
// configuration, which the app follows when that changes, its own, or none.

export interface Own {
  from: "usual" | "own" | "none";
  n: string;
}

export interface OwnRate extends Own {
  window: Span;
}

export const sizes = { byte: 1, megabyte: 1024 ** 2, gigabyte: 1024 ** 3 } as const;
export type SizeUnit = keyof typeof sizes;

export interface OwnSize extends Own {
  unit: SizeUnit;
}

export interface Limits {
  send: OwnRate;
  typing: OwnRate;
  search: OwnRate;
  report: OwnRate;
  uploads: Own;
  bytes: OwnSize;
  mentions: Own;
}

// What lark takes at most.
const mostTimes = 1_000_000;
const mostSeconds = 600;
const mostBytes = 1024 ** 4;
const mostMentions = 500;

const rates = { send: "sendRate", typing: "typingRate", search: "searchRate", report: "reportRate" } as const;
type RateName = keyof typeof rates;
const names = Object.keys(rates) as RateName[];

const whole = (text: string) => (/^\d{1,13}$/.test(text.trim()) ? Number(text) : Number.NaN);
const within = (text: string, max: number): Mistake | undefined => (whole(text) >= 1 && whole(text) <= max ? undefined : ["number", { min: 1, max }]);

// fromOf tells a limit that an app leaves out from one that is zero.
const fromOf = (v: unknown, n: number): Own["from"] => (v === undefined || v === null ? "usual" : n ? "own" : "none");

function rateOf(set: Rate | null | undefined, usual: Rate | null | undefined): OwnRate {
  const shown = set ?? usual;
  // The configuration may have a longer time than an app can set.
  const seconds = Math.min(Number(shown?.windowSeconds) || Number(usual?.windowSeconds) || 10, mostSeconds);
  return { from: fromOf(set, set?.max ?? 0), n: String(shown?.max || usual?.max || 10), window: spanOf(seconds) };
}

function sizeOf(bytes: number): { n: string; unit: SizeUnit } {
  const unit = (["gigabyte", "megabyte"] as const).find((u) => bytes % sizes[u] === 0) ?? "byte";
  return { n: String(bytes / sizes[unit]), unit };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// limitsFor is the form of an app's limits, where the usual ones are as given.
export function limitsFor(usual: UserLimits): Group<Limits> {
  const read = ({ limits: l }: AppRules): Limits => ({
    send: rateOf(l?.sendRate, usual.sendRate),
    typing: rateOf(l?.typingRate, usual.typingRate),
    search: rateOf(l?.searchRate, usual.searchRate),
    report: rateOf(l?.reportRate, usual.reportRate),
    uploads: { from: fromOf(l?.dailyUploads, Number(l?.dailyUploads)), n: String(Number(l?.dailyUploads) || Number(usual.dailyUploads) || 300) },
    bytes: { from: fromOf(l?.dailyUploadBytes, Number(l?.dailyUploadBytes)), ...sizeOf(Number(l?.dailyUploadBytes) || Number(usual.dailyUploadBytes) || sizes.gigabyte) },
    mentions: { from: fromOf(l?.maxMentions, l?.maxMentions ?? 0), n: String(l?.maxMentions || usual.maxMentions || 50) },
  });
  return {
    read,
    write: (d, r) => {
      const was = read(r);
      const out: UserLimits = { ...r.limits };
      // What nobody changed stays as it came, and what is as usual is left out.
      const put = <K extends keyof UserLimits>(key: K, name: keyof Limits, value: () => UserLimits[K]) => {
        if (same(d[name], was[name])) return;
        if (d[name].from === "usual") delete out[key];
        else out[key] = value();
      };
      for (const name of names) put(rates[name], name, () => (d[name].from === "none" ? { max: 0, windowSeconds: "0" } : { max: whole(d[name].n), windowSeconds: String(secondsOf(d[name].window)) }));
      put("dailyUploads", "uploads", () => (d.uploads.from === "none" ? "0" : String(whole(d.uploads.n))));
      put("dailyUploadBytes", "bytes", () => (d.bytes.from === "none" ? "0" : String(whole(d.bytes.n) * sizes[d.bytes.unit])));
      put("maxMentions", "mentions", () => whole(d.mentions.n));
      return { limits: out };
    },
    check: (d) => {
      const out: Mistakes<Limits> = {};
      const note = (name: keyof Limits, mistake: Mistake | undefined) => {
        if (d[name].from === "own" && mistake) out[name] = mistake;
      };
      for (const name of names) {
        const seconds = secondsOf(d[name].window);
        note(name, within(d[name].n, mostTimes) ?? (seconds === null || seconds > mostSeconds ? ["window"] : undefined));
      }
      note("uploads", within(d.uploads.n, mostTimes));
      note("bytes", within(d.bytes.n, mostBytes / sizes[d.bytes.unit]));
      note("mentions", within(d.mentions.n, mostMentions));
      return out;
    },
  };
}
