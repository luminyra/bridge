import { zodResolver } from "@hookform/resolvers/zod";
import { FormField } from "@luminyra/console/form-field";
import { FormSection } from "@luminyra/console/form-section";
import { useAction } from "@luminyra/console/lib/use-action";
import { Button } from "@luminyra/console/ui/button";
import { Field, FieldDescription, FieldLabel } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { Switch } from "@luminyra/console/ui/switch";
import { Textarea } from "@luminyra/console/ui/textarea";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import { type AccountRates, api, type App, appPath, type Rate } from "@/lib/api";
import { splitList } from "@/lib/lines";
import { count, secondsOf, time, typed } from "@/lib/times";

// Security is what an app asks of passwords and usernames, how long its
// sessions and codes last and how often accounts may be tried. Each part shows
// once ward can set it; the bounds are ward's own.
export function Security({ app }: { app: App }) {
  return (
    <>
      {app.passwordPolicy && <Passwords app={app} policy={app.passwordPolicy} />}
      {app.usernamePolicy && <Usernames app={app} policy={app.usernamePolicy} />}
      {app.sessionPolicy && <Sessions app={app} policy={app.sessionPolicy} />}
      {app.codePolicy && <Codes app={app} policy={app.codePolicy} />}
      {app.deviceLoginLifetime && <Approvals app={app} lifetime={app.deviceLoginLifetime} />}
      {app.accountRates && <AccountLimit key="login" app={app} rates={app.accountRates} kind="login" />}
      {app.accountRates && <AccountLimit key="mail" app={app} rates={app.accountRates} kind="mail" />}
      {app.textRate && <Texts app={app} rate={app.textRate} />}
    </>
  );
}

// Reset returns a setting to what ward's configuration says.
function Reset({ shown, onReset }: { shown: boolean; onReset: () => Promise<unknown> }) {
  const { t } = useTranslation();
  const reset = useAction({ mutationFn: onReset, onSuccess: () => toast.success(t("common.saved")) });
  if (!shown) return <p className="mt-2 text-sm text-muted-foreground">{t("security.isDefault")}</p>;
  return (
    <Button type="button" variant="outline" size="sm" className="mt-3" disabled={reset.isPending} onClick={() => reset.mutate()}>
      {t("security.useDefault")}
    </Button>
  );
}

const lengths = { least: 8, most: 64 };

function Passwords({ app, policy }: { app: App; policy: NonNullable<App["passwordPolicy"]> }) {
  const { t } = useTranslation();
  const available = policy.breachCheckAvailable ?? false;
  const form = useForm({
    resolver: zodResolver(z.object({ minLength: count(lengths.least, lengths.most), breachCheck: z.boolean() })),
    values: { minLength: String(policy.minLength), breachCheck: policy.breachCheck ?? false },
  });
  return (
    <FormSection
      form={form}
      title={t("security.passwords")}
      description={t("security.passwordsHint")}
      onSubmit={({ minLength, breachCheck }) => api.post(appPath(app.appId, ":setPasswordPolicy"), { minLength, ...(available && { breachCheck }) })}
    >
      <FormField control={form.control} name="minLength" label={t("security.minLength")} description={t("security.range", lengths)}>
        {(field) => <Input {...field} inputMode="numeric" />}
      </FormField>
      <FormField control={form.control} name="breachCheck">
        {({ value, onChange, id }) => (
          <Field orientation="horizontal">
            <Switch id={id} checked={value} onCheckedChange={onChange} disabled={!available} />
            <div>
              <FieldLabel htmlFor={id}>{t("security.breachCheck")}</FieldLabel>
              <FieldDescription>{t(available ? "security.breachCheckHint" : "security.breachCheckMissing")}</FieldDescription>
            </div>
          </Field>
        )}
      </FormField>
    </FormSection>
  );
}

function Usernames({ app, policy }: { app: App; policy: NonNullable<App["usernamePolicy"]> }) {
  const { t } = useTranslation();
  const form = useForm({
    resolver: zodResolver(z.object({ changeInterval: time("day", 0, 3650), hold: time("day", 0, 3650), reserved: z.string(), givenPrefix: z.string().trim().regex(/^([A-Za-z][A-Za-z0-9_.-]{0,15})?$/, t("security.givenPrefixInvalid")) })),
    values: { changeInterval: typed(policy.changeInterval, "day"), hold: typed(policy.hold, "day"), reserved: policy.reserved.join("\n"), givenPrefix: policy.givenPrefix ?? "" },
  });
  // A ward before v0.40.0 knows no prefix and refuses the field.
  const gives = policy.givenPrefix !== undefined;
  return (
    <FormSection
      form={form}
      title={t("security.usernames")}
      description={t("security.usernamesHint")}
      onSubmit={({ reserved, givenPrefix, ...times }) =>
        api.post(appPath(app.appId, ":setUsernamePolicy"), { ...times, reserved: splitList(reserved), ...(gives && { givenPrefix }) })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="changeInterval" label={t("security.changeInterval")} description={t("security.changeIntervalHint")}>
          {(field) => <Input {...field} inputMode="decimal" />}
        </FormField>
        <FormField control={form.control} name="hold" label={t("security.hold")} description={t("security.holdHint")}>
          {(field) => <Input {...field} inputMode="decimal" />}
        </FormField>
      </div>
      {gives && (
        <FormField control={form.control} name="givenPrefix" label={t("security.givenPrefix")} description={t("security.givenPrefixHint")}>
          {(field) => <Input {...field} spellCheck={false} autoCapitalize="none" className="font-mono" />}
        </FormField>
      )}
      <FormField control={form.control} name="reserved" label={t("security.reserved")} description={t("security.reservedHint")}>
        {(field) => <Textarea {...field} spellCheck={false} className="min-h-20 font-mono" />}
      </FormField>
    </FormSection>
  );
}

// An hour, in days.
const leastSession = 1 / 24;

function Sessions({ app, policy }: { app: App; policy: NonNullable<App["sessionPolicy"]> }) {
  const { t } = useTranslation();
  const days = time("day", leastSession, 365, () => t("security.sessionRange"));
  const form = useForm({
    resolver: zodResolver(z.object({ idle: days, lifetime: days }).refine((v) => secondsOf(v.lifetime) >= secondsOf(v.idle), { path: ["lifetime"], error: t("security.lifetimeShort") })),
    values: { idle: typed(policy.idle, "day"), lifetime: typed(policy.lifetime, "day") },
  });
  const save = (times: object) => api.post(appPath(app.appId, ":setSessionPolicy"), times);
  return (
    <FormSection
      form={form}
      title={t("security.sessions")}
      description={t("security.sessionsHint")}
      aside={<Reset shown={policy.customized} onReset={() => save({})} />}
      ask={(v) => (secondsOf(v.lifetime) < secondsOf(policy.lifetime) ? { description: t("security.sessionsShorter"), confirmLabel: t("common.save") } : undefined)}
      onSubmit={save}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="idle" label={t("security.idle")} description={t("security.idleHint")}>
          {(field) => <Input {...field} inputMode="decimal" />}
        </FormField>
        <FormField control={form.control} name="lifetime" label={t("security.lifetime")} description={t("security.lifetimeHint")}>
          {(field) => <Input {...field} inputMode="decimal" />}
        </FormField>
      </div>
    </FormSection>
  );
}

const codeMinutes = { least: 1, most: 30 };
const attempts = { least: 3, most: 10 };

function Codes({ app, policy }: { app: App; policy: NonNullable<App["codePolicy"]> }) {
  const { t } = useTranslation();
  const form = useForm({
    resolver: zodResolver(z.object({ lifetime: time("minute", codeMinutes.least, codeMinutes.most), maxAttempts: count(attempts.least, attempts.most) })),
    values: { lifetime: typed(policy.lifetime, "minute"), maxAttempts: String(policy.maxAttempts) },
  });
  return (
    <FormSection form={form} title={t("security.codes")} description={t("security.codesHint")} onSubmit={(v) => api.post(appPath(app.appId, ":setCodePolicy"), v)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="lifetime" label={t("security.codeLifetime")} description={t("security.range", codeMinutes)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
        <FormField control={form.control} name="maxAttempts" label={t("security.attempts")} description={t("security.range", attempts)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
      </div>
    </FormSection>
  );
}

const approvalMinutes = { least: 1, most: 10 };

// Approvals is how long a sign-in waits for another device. Whether users may
// sign in that way is a setting of its own.
function Approvals({ app, lifetime }: { app: App; lifetime: string }) {
  const { t } = useTranslation();
  const form = useForm({
    resolver: zodResolver(z.object({ lifetime: time("minute", approvalMinutes.least, approvalMinutes.most) })),
    values: { lifetime: typed(lifetime, "minute") },
  });
  return (
    <FormSection form={form} title={t("security.approvals")} description={t("security.approvalsHint")} onSubmit={(v) => api.post(appPath(app.appId, ":setDeviceLoginLifetime"), v)}>
      <FormField control={form.control} name="lifetime" label={t("security.approvalLifetime")} description={t("security.range", approvalMinutes)}>
        {(field) => <Input {...field} inputMode="numeric" />}
      </FormField>
    </FormSection>
  );
}

// The bounds of each limit: calls from one address, calls from all, and the
// window in minutes.
const bounds = {
  login: { perSource: { least: 3, most: 50 }, perAccount: { least: 10, most: 200 }, window: { least: 30, most: 1440 } },
  mail: { perSource: { least: 1, most: 20 }, perAccount: { least: 1, most: 60 }, window: { least: 10, most: 1440 } },
} as const;

// ratesOf are the rates that the pool set itself; ward replaces them all at
// once, so a change of one kind sends the other along.
function ratesOf(rates: AccountRates) {
  return {
    login: rates.loginCustomized ? { loginPerSource: rates.loginPerSource, loginPerAccount: rates.loginPerAccount } : {},
    mail: rates.mailCustomized ? { mailPerSource: rates.mailPerSource, mailPerAccount: rates.mailPerAccount } : {},
  };
}

function AccountLimit({ app, rates, kind }: { app: App; rates: AccountRates; kind: "login" | "mail" }) {
  const { t } = useTranslation();
  const of = bounds[kind];
  const source = kind === "login" ? rates.loginPerSource : rates.mailPerSource;
  const account = kind === "login" ? rates.loginPerAccount : rates.mailPerAccount;
  const window = time("minute", of.window.least, of.window.most);
  const form = useForm({
    resolver: zodResolver(
      z
        .object({ sourceMax: count(of.perSource.least, of.perSource.most), sourceWindow: window, accountMax: count(of.perAccount.least, of.perAccount.most), accountWindow: window })
        .refine((v) => v.accountMax >= v.sourceMax, { path: ["accountMax"], error: t("security.accountFewer") }),
    ),
    values: { sourceMax: String(source.max), sourceWindow: typed(source.window, "minute"), accountMax: String(account.max), accountWindow: typed(account.window, "minute") },
  });
  const save = (own: { perSource: Rate; perAccount: Rate } | undefined) => {
    const other = kind === "login" ? ratesOf(rates).mail : ratesOf(rates).login;
    const these = own && (kind === "login" ? { loginPerSource: own.perSource, loginPerAccount: own.perAccount } : { mailPerSource: own.perSource, mailPerAccount: own.perAccount });
    return api.post(appPath(app.appId, ":setAccountRates"), { ...other, ...these });
  };
  return (
    <FormSection
      form={form}
      title={t(`security.${kind}Limit`)}
      description={t(`security.${kind}LimitHint`)}
      aside={<Reset shown={kind === "login" ? rates.loginCustomized : rates.mailCustomized} onReset={() => save(undefined)} />}
      onSubmit={(v) => save({ perSource: { max: v.sourceMax, window: v.sourceWindow }, perAccount: { max: v.accountMax, window: v.accountWindow } })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="sourceMax" label={t("security.fromOne")} description={t("security.range", of.perSource)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
        <FormField control={form.control} name="sourceWindow" label={t("security.window")} description={t("security.range", of.window)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
        <FormField control={form.control} name="accountMax" label={t("security.fromAll")} description={t("security.range", of.perAccount)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
        <FormField control={form.control} name="accountWindow" label={t("security.window")} description={t("security.range", of.window)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
      </div>
    </FormSection>
  );
}

const texts = { max: { least: 1, most: 100_000 }, window: { least: 1, most: 1440 } };

function Texts({ app, rate }: { app: App; rate: NonNullable<App["textRate"]> }) {
  const { t } = useTranslation();
  const form = useForm({
    resolver: zodResolver(z.object({ max: count(texts.max.least, texts.max.most), window: time("minute", texts.window.least, texts.window.most) })),
    values: { max: String(rate.perApp.max), window: typed(rate.perApp.window, "minute") },
  });
  const save = (perApp?: Rate) => api.post(appPath(app.appId, ":setTextRate"), perApp ? { perApp } : {});
  return (
    <FormSection form={form} title={t("security.texts")} description={t("security.textsHint")} aside={<Reset shown={rate.customized} onReset={() => save()} />} onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField control={form.control} name="max" label={t("security.textsMax")} description={t("security.range", texts.max)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
        <FormField control={form.control} name="window" label={t("security.window")} description={t("security.range", texts.window)}>
          {(field) => <Input {...field} inputMode="numeric" />}
        </FormField>
      </div>
    </FormSection>
  );
}
