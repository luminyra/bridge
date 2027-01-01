import { Field, FieldDescription, FieldError, FieldLabel } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import type { AppSettings, BoundName } from "@/lib/api";
import { count } from "@/lib/format";
import { badBound, boundNames, boundsDraft, boundsOf, leastOf } from "@/lib/rules";

import { Group } from "./group";

// Bounds are how much the app takes of what is new. There are none to set at a
// murmur that does not say how high they may be.
export function Bounds({ of: s }: { of: AppSettings }) {
  const { t } = useTranslation();
  const { highest } = s;
  if (!highest) return null;
  const before = boundsDraft(s.rules.bounds);
  return (
    <Group of={s} title={t("boundRules.title")} description={t("boundRules.description")} read={(r) => boundsDraft(r.bounds)} write={(v) => ({ bounds: boundsOf(v) })} wrong={(v) => boundNames.some((n) => badBound(n, v[n], before[n], highest[n]))}>
      {({ value, set, readOnly }) => (
        <div className="grid gap-4 sm:grid-cols-2">
          {boundNames.map((n) => (
            <Bound key={n} name={n} value={value[n]} highest={highest[n]} bad={badBound(n, value[n], before[n], highest[n])} readOnly={readOnly} onChange={(text) => set({ ...value, [n]: text })} />
          ))}
        </div>
      )}
    </Group>
  );
}

function Bound({ name, value, highest, bad, readOnly, onChange }: { name: BoundName; value: string; highest: number; bad: boolean; readOnly: boolean; onChange: (text: string) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const label = t(`boundRules.${name}`);
  if (readOnly) {
    return (
      <Field>
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm text-muted-foreground">{count(Number(value || highest))}</span>
      </Field>
    );
  }
  const range = { least: count(leastOf(name)), most: count(highest) };
  return (
    <Field data-invalid={bad}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={value} placeholder={name === "subscriptions" ? String(highest) : undefined} inputMode="numeric" autoComplete="off" aria-invalid={bad} aria-describedby={bad ? `${id}-error ${id}-hint` : `${id}-hint`} onChange={(e) => onChange(e.target.value)} />
      {bad && <FieldError id={`${id}-error`}>{t("boundRules.bad", range)}</FieldError>}
      <FieldDescription id={`${id}-hint`}>{t(name === "subscriptions" ? "boundRules.rangeOrEmpty" : leastOf(name) === 0 ? "boundRules.rangeOrNone" : "boundRules.range", range)}</FieldDescription>
    </Field>
  );
}
