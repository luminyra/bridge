import { ErrorAlert } from "@luminyra/console/error-alert";
import { Facts } from "@luminyra/console/facts";
import { PageHeader } from "@luminyra/console/page-header";
import { Settings } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { TagInput } from "@luminyra/console/tag-input";
import { Field, FieldDescription, FieldLabel } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";

import { currencyLabel } from "@/components/money";
import { useMaySetUp, useSession } from "@/context/session";
import { Edited } from "@/features/apps/edited";
import { useApps } from "@/hooks/use-apps";
import { api, ApiError, type CurrencyUse, type RuleChoices, type Rules, rulesPath } from "@/lib/api";
import { rulesQuery } from "@/lib/queries";
import { dropped, early, maxCurrencies, maxDays, minDays } from "@/lib/rules";

// till replaces the three together, and refuses when somebody else changed them
// since they were read.
const save = (r: Rules, change: Partial<RuleChoices>) => api.put<Rules>(rulesPath, { revision: r.revision, currencies: r.currencies, reconcile_at: r.reconcile_at, reconcile_days: r.reconcile_days, ...change });

// RulesPage is what holds for till as a whole. What nobody set here follows
// till's configuration file.
export function RulesPage() {
  const { t } = useTranslation();
  const q = useQuery(rulesQuery);
  const older = q.error instanceof ApiError && q.error.status === 404;
  return (
    <>
      <PageHeader title={t("nav.pages.rules")} description={t("rules.description")} />
      <ErrorAlert error={older ? t("rules.older") : q.error} className="mb-5" />
      {q.isPending && <Skeleton className="h-96 rounded-xl" role="status" aria-label={t("common.loading")} />}
      {q.data && (
        <div className="flex flex-col gap-5">
          <Settings>
            <Currencies rules={q.data} />
          </Settings>
          <Settings>
            <Time rules={q.data} />
            <Days rules={q.data} />
          </Settings>
          {q.data.update_time && (
            <Facts
              items={[
                [t("rules.updated"), <When key="updated" value={q.data.update_time} ago />],
                !!q.data.updated_by && [t("rules.by"), q.data.updated_by],
              ]}
            />
          )}
        </div>
      )}
    </>
  );
}

function Currencies({ rules: r }: { rules: Rules }) {
  const { t } = useTranslation();
  const may = useMaySetUp();
  const { me } = useSession();
  const id = useId();
  // No list is the file's, an empty one any currency. One that is being written
  // may be empty too, so what was picked is kept beside it.
  const value = { from: r.currencies === null ? "config" : r.currencies.length ? "only" : "any", list: r.currencies ?? [] };
  const choice = (v: typeof value) => (v.from === "config" ? null : v.from === "any" ? [] : v.list);
  const missing = (v: typeof value) => dropped(r.uses, r.in_force.currencies, choice(v) ?? r.configured.currencies);
  const words = (list: string[]) => list.join(", ");
  const check = (v: typeof value) => {
    if (v.from === "only" && !v.list.length) throw new Error(t("rules.currenciesEmpty"));
    if (v.list.some((c) => !/^[A-Z]{3}$/.test(c))) throw new Error(t("forms.currency"));
    if (v.list.length > maxCurrencies) throw new Error(t("rules.maxCurrencies", { max: maxCurrencies }));
    if (missing(v).length) throw new Error(t("rules.stillUsed", { currencies: words(missing(v)) }));
  };
  const known = [...new Set([...r.uses.map((u) => u.currency), ...r.configured.currencies, ...me.currencies])].sort();
  return (
    <Edited
      key={JSON.stringify(value)}
      title={t("rules.currencies")}
      description={t("rules.currenciesHint")}
      value={value}
      onSave={async (v) => {
        check(v);
        await save(r, { currencies: choice(v) }).catch((e: unknown) => {
          // Something came to use one meanwhile.
          throw e instanceof ApiError && e.code === "TILL_IN_USE" ? new ApiError(e.status, e.code, t("rules.usedHint"), e.detail, e.field) : e;
        });
      }}
    >
      {(v, set) => (
        <>
          <Field>
            <FieldLabel htmlFor={`${id}-from`}>{t("rules.source")}</FieldLabel>
            <SelectDropdown
              id={`${id}-from`}
              disabled={!may}
              value={v.from}
              onChange={(from) => set({ from, list: from !== "only" ? [] : v.list.length ? v.list : r.in_force.currencies.length ? r.in_force.currencies : known })}
              items={[
                { value: "config", label: t("rules.config", { value: words(r.configured.currencies) || t("rules.anyShort") }) },
                { value: "only", label: t("rules.only") },
                { value: "any", label: t("rules.any") },
              ]}
            />
          </Field>
          {v.from === "only" && (
            <Field>
              <FieldLabel htmlFor={`${id}-list`}>{t("rules.currenciesLabel")}</FieldLabel>
              <TagInput id={`${id}-list`} mono disabled={!may} value={v.list} onChange={(list) => set({ ...v, list: [...new Set(list.map((c) => c.toUpperCase()))] })} placeholder="USD" show={currencyLabel} suggestions={known.map((c) => ({ value: c, label: currencyLabel(c) }))} />
            </Field>
          )}
          {missing(v).length > 0 && <p role="status" className="text-sm text-warning">{t("rules.stillUsed", { currencies: words(missing(v)) })}</p>}
          <Uses uses={r.uses} />
        </>
      )}
    </Edited>
  );
}

// Uses says what has to go before a currency can.
function Uses({ uses }: { uses: CurrencyUse[] }) {
  const { t } = useTranslation();
  const apps = useApps();
  if (!uses.length) return null;
  const what = (u: CurrencyUse): string => {
    const names = { id: u.id, app: u.app ? apps(u.app).name : "" };
    if (u.kind === "provider") return t(`providers.${u.id as "alipay"}`);
    return u.kind === "plan" ? t("rules.usePlan", names) : u.kind === "pack" ? t("rules.usePack", names) : t("rules.useTopUp", names);
  };
  const currencies = [...new Set(uses.map((u) => u.currency))].sort();
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t("rules.used")}</p>
      <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        {currencies.map((c) => (
          <li key={c} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
            <span className="text-foreground">{currencyLabel(c)}</span>
            <span className="break-words">{uses.filter((u) => u.currency === c).map(what).join(" · ")}</span>
          </li>
        ))}
      </ul>
      <FieldDescription>{t("rules.usedHint")}</FieldDescription>
    </div>
  );
}

// Own picks between the configuration file and what is set here.
function Own({ own, configured, onChange, children }: { own: boolean; configured: string; onChange: (own: boolean) => void; children: ReactNode }) {
  const { t } = useTranslation();
  const may = useMaySetUp();
  const id = useId();
  return (
    <>
      <Field>
        <FieldLabel htmlFor={id}>{t("rules.source")}</FieldLabel>
        <SelectDropdown
          id={id}
          disabled={!may}
          value={own ? "own" : "config"}
          onChange={(v) => onChange(v === "own")}
          items={[
            { value: "config", label: t("rules.config", { value: configured }) },
            { value: "own", label: t("rules.own") },
          ]}
        />
      </Field>
      {own && children}
    </>
  );
}

function Time({ rules: r }: { rules: Rules }) {
  const { t } = useTranslation();
  const may = useMaySetUp();
  const id = useId();
  return (
    <Edited key={`at ${r.reconcile_at}`} title={t("rules.reconcileAt")} description={t("rules.reconcileAtHint")} value={r.reconcile_at} onSave={(reconcile_at) => save(r, { reconcile_at })}>
      {(v, set) => (
        <>
          <Own own={v !== null} configured={`${r.configured.reconcile_at} UTC`} onChange={(own) => set(own ? r.in_force.reconcile_at : null)}>
            <Field>
              <FieldLabel htmlFor={id}>{t("rules.time")}</FieldLabel>
              <Input id={id} type="time" required disabled={!may} value={v ?? ""} onChange={(e) => set(e.target.value)} className="w-40 tabular-nums" />
            </Field>
          </Own>
          {early(v ?? r.configured.reconcile_at) && <p className="text-sm text-warning">{t("rules.early")}</p>}
          {r.reconcile_off ? <p className="text-sm text-warning">{t("rules.off")}</p> : r.next_reconcile_time && <Facts items={[[t("rules.next"), <When key="next" value={r.next_reconcile_time} />]]} />}
        </>
      )}
    </Edited>
  );
}

function Days({ rules: r }: { rules: Rules }) {
  const { t } = useTranslation();
  const may = useMaySetUp();
  const id = useId();
  // As it is typed: an empty field is no number yet, and the browser asks for one.
  const value = r.reconcile_days === null ? null : String(r.reconcile_days);
  return (
    <Edited key={`days ${value}`} title={t("rules.reconcileDays")} description={t("rules.reconcileDaysHint")} value={value} onSave={(v) => save(r, { reconcile_days: v === null ? null : Number(v) })}>
      {(v, set) => (
        <Own own={v !== null} configured={t("rules.dayCount", { count: r.configured.reconcile_days })} onChange={(own) => set(own ? String(r.in_force.reconcile_days) : null)}>
          <Field>
            <FieldLabel htmlFor={id}>{t("rules.days", { min: minDays, max: maxDays })}</FieldLabel>
            <Input id={id} type="number" inputMode="numeric" required min={minDays} max={maxDays} step={1} disabled={!may} value={v ?? ""} onChange={(e) => set(e.target.value)} className="w-40 tabular-nums" />
          </Field>
        </Own>
      )}
    </Edited>
  );
}
