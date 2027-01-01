import { Clock, Gauge, HardDrive, InfinityIcon, Undo2 } from "lucide-react";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Input } from "@luminyra/console/ui/input";
import type { QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { AppRules, AppSettings, UserLimits } from "@/lib/api";
import { bytes, count, duration } from "@/lib/format";
import { type Limits, limitsFor, type Own, type OwnRate, type OwnSize, sizes, type SizeUnit } from "@/lib/limits";
import { type Mistake, rulesOf } from "@/lib/rules";
import { secondsOf } from "@/lib/span";

import { Labelled, useMistake } from "./fields";
import { Group, type Question } from "./group";

const rates = ["send", "typing", "search", "report"] as const;

function setRate(set: (change: Partial<Limits>) => void, name: (typeof rates)[number], rate: OwnRate) {
  const change: Partial<Limits> = {};
  change[name] = rate;
  set(change);
}

// LimitRules is how much one person does in the app. A lark that does not know
// limits by app says no usual ones, and there is nothing to set.
export function LimitRules({ settings: s, save, ask, invalidates }: { settings: AppSettings; save: (change: Partial<AppRules>) => Promise<unknown>; ask: (change: Partial<AppRules>) => Question | undefined; invalidates: QueryKey[] }) {
  return s.defaultLimits ? <Shown settings={s} usual={s.defaultLimits} save={save} ask={ask} invalidates={invalidates} /> : null;
}

function Shown({ settings: s, usual, save, ask, invalidates }: Parameters<typeof LimitRules>[0] & { usual: UserLimits }) {
  const { t } = useTranslation();
  const rules = rulesOf(s);
  const form = limitsFor(usual);
  const d = form.read(rules);

  const times = (n: number, seconds: number) => (n ? t("settings.limits.times", { n: count(n), time: duration(seconds) }) : t("settings.noLimit"));
  const plain = (n: number, worded: (n: number) => string = count) => (n ? worded(n) : t("settings.noLimit"));
  // What each limit usually is, and what it is now.
  const was: Record<keyof Limits, string> = {
    send: times(usual.sendRate?.max ?? 0, Number(usual.sendRate?.windowSeconds)),
    typing: times(usual.typingRate?.max ?? 0, Number(usual.typingRate?.windowSeconds)),
    search: times(usual.searchRate?.max ?? 0, Number(usual.searchRate?.windowSeconds)),
    report: times(usual.reportRate?.max ?? 0, Number(usual.reportRate?.windowSeconds)),
    uploads: plain(Number(usual.dailyUploads)),
    bytes: plain(Number(usual.dailyUploadBytes), bytes),
    mentions: plain(usual.maxMentions ?? 0),
  };
  const fact = (name: keyof Limits, own: () => string) => (d[name].from === "usual" ? t("settings.limits.usual", { value: was[name] }) : d[name].from === "none" ? t("settings.noLimit") : own());
  return (
    <Group
      title={t("settings.limits.title")}
      description={t("settings.limits.hint")}
      value={d}
      facts={[
        ...rates.map((name): [string, string] => [t(`settings.limits.${name}`), fact(name, () => times(Number(d[name].n), secondsOf(d[name].window) ?? 0))]),
        [t("settings.limits.uploads"), fact("uploads", () => count(Number(d.uploads.n)))],
        [t("settings.limits.bytes"), fact("bytes", () => bytes(Number(d.bytes.n) * sizes[d.bytes.unit]))],
        [t("settings.limits.mentions"), fact("mentions", () => count(Number(d.mentions.n)))],
      ]}
      check={form.check}
      ask={(v) => ask(form.write(v, rules))}
      save={(v) => save(form.write(v, rules))}
      invalidates={invalidates}
    >
      {(v, set, wrong) => (
        <>
          {rates.map((name) => <RateField key={name} label={t(`settings.limits.${name}`)} hint={t(`settings.limits.${name}Hint`)} usual={was[name]} value={v[name]} onChange={(next) => setRate(set, name, next)} mistake={wrong[name]} />)}
          <OwnField label={t("settings.limits.uploads")} hint={t("settings.limits.uploadsHint")} usual={was.uploads} value={v.uploads} onChange={(uploads) => set({ uploads })} mistake={wrong.uploads} />
          <SizeField label={t("settings.limits.bytes")} hint={t("settings.limits.bytesHint")} usual={was.bytes} value={v.bytes} onChange={(size) => set({ bytes: size })} mistake={wrong.bytes} />
          <OwnField label={t("settings.limits.mentions")} hint={t("settings.limits.mentionsHint")} usual={was.mentions} value={v.mentions} onChange={(mentions) => set({ mentions })} mistake={wrong.mentions} bounded />
        </>
      )}
    </Group>
  );
}

interface FieldOf<V> {
  label: string;
  hint: string;
  // usual words the limit of lark's configuration.
  usual: string;
  value: V;
  onChange: (v: V) => void;
  mistake?: Mistake;
}

// OwnField is the usual limit, a number of the app's own, with what else
// belongs to it, or none, unless it is bounded.
function OwnField<V extends Own>({ label, hint, usual, value, onChange, mistake, bounded, children }: FieldOf<V> & { bounded?: boolean; children?: ReactNode }) {
  const { t } = useTranslation();
  const wording = useMistake();
  const own = value.from === "own";
  return (
    <Labelled label={label} hint={hint} wrong={wording(mistake)}>
      {(control) => (
        <div className="flex flex-wrap items-center gap-2">
          <SelectDropdown
            id={own ? undefined : control.id}
            aria-label={own ? t("settings.limitOf", { label }) : undefined}
            className={own ? "w-36" : "w-72 max-w-full"}
            value={value.from}
            onChange={(from) => onChange({ ...value, from: from as Own["from"] })}
            items={[
              { value: "usual", icon: <Undo2 />, label: t("settings.limits.usual", { value: usual }) },
              { value: "own", icon: <Gauge />, label: t("settings.atMost") },
              ...(bounded ? [] : [{ value: "none", icon: <InfinityIcon />, label: t("settings.noLimit") }]),
            ]}
          />
          {own && <Input {...control} inputMode="numeric" autoComplete="off" className="w-28! tabular-nums" value={value.n} onChange={(e) => onChange({ ...value, n: e.target.value })} />}
          {own && children}
        </div>
      )}
    </Labelled>
  );
}

function RateField(field: FieldOf<OwnRate>) {
  const { t } = useTranslation();
  const { label, value, onChange } = field;
  return (
    <OwnField {...field}>
      <span className="text-sm text-muted-foreground">{t("settings.limits.per")}</span>
      <Input aria-label={t("settings.limits.windowOf", { label })} aria-invalid={!!field.mistake} inputMode="numeric" autoComplete="off" className="w-20! tabular-nums" value={value.window.n} onChange={(e) => onChange({ ...value, window: { ...value.window, n: e.target.value } })} />
      <SelectDropdown icon={<Clock />} aria-label={t("settings.unitOf", { label })} className="w-32" value={value.window.unit} onChange={(unit) => onChange({ ...value, window: { ...value.window, unit: unit as "second" | "minute" } })} items={(["second", "minute"] as const).map((u) => ({ value: u, label: t(`settings.units.${u}`) }))} />
    </OwnField>
  );
}

function SizeField(field: FieldOf<OwnSize>) {
  const { t } = useTranslation();
  const { label, value, onChange } = field;
  return (
    <OwnField {...field}>
      <SelectDropdown icon={<HardDrive />} aria-label={t("settings.unitOf", { label })} className="w-32" value={value.unit} onChange={(unit) => onChange({ ...value, unit: unit as SizeUnit })} items={(Object.keys(sizes) as SizeUnit[]).map((u) => ({ value: u, label: t(`settings.limits.sizes.${u}`) }))} />
    </OwnField>
  );
}
