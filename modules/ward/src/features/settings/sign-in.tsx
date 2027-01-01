import { optionIcon } from "@luminyra/console/option-icons";
import { Ban, CircleCheck, RefreshCw } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckList } from "@luminyra/console/check-list";
import { Copyable } from "@luminyra/console/facts";
import { FormField } from "@luminyra/console/form-field";
import { FormSection } from "@luminyra/console/form-section";
import { PageHeader } from "@luminyra/console/page-header";
import { Settings } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { Switch } from "@luminyra/console/ui/switch";
import { Textarea } from "@luminyra/console/ui/textarea";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useSession } from "@/context/session";
import { signUpRequest } from "@/lib/admission";
import { api, type App, appPath } from "@/lib/api";
import { useConsoleWays } from "@/lib/console-ways";
import { lines } from "@/lib/lines";
import { appsQuery, useApp } from "@/lib/queries";
import { whole } from "@/lib/schemas";

import { Security } from "./security";

const page = getRouteApi("/apps/$app/sign-in");

// SignIn is how users get in to an app: with what, from which pages, and
// what a sign-in does to their other devices.
export function SignIn() {
  const { t } = useTranslation();
  const app = useApp(page.useParams().app);
  if (!app) return null;
  return (
    <div key={app.appId}>
      <PageHeader title={t("nav.pages.signIn")} description={t("signIn.description")} />
      <Settings>
        <Methods app={app} />
        <SignUp app={app} />
        <Redirects app={app} />
        <Origins app={app} />
        <Passkeys app={app} />
        <AnotherDevice app={app} />
        <Policy app={app} />
        <Security app={app} />
      </Settings>
    </div>
  );
}

const some = (message: string) => z.array(z.string()).min(1, { error: message });

function Methods({ app }: { app: App }) {
  const { t } = useTranslation();
  const warn = useConsoleWays();
  const ask = ({ methods }: { methods: string[] }) => {
    const description = warn(app, { ...app, signIn: methods });
    return description ? { description, confirmLabel: t("common.save") } : undefined;
  };
  const form = useForm({ resolver: zodResolver(z.object({ methods: some(t("signIn.pickOne")) })), values: { methods: app.signIn } });
  return (
    <FormSection form={form} title={t("signIn.methodsTitle")} description={t("signIn.methodsHint")} ask={ask} onSubmit={(v) => api.post(appPath(app.appId, ":setSignIn"), v)}>
      <FormField control={form.control} name="methods">
        {(field) => (
          <CheckList
            value={field.value}
            onChange={field.onChange}
            items={[
              { value: "password", label: t("signIn.methods.password") },
              { value: "code", label: t("signIn.methods.code"), hint: t("signIn.codeHint") },
            ]}
          />
        )}
      </FormField>
    </FormSection>
  );
}

function SignUp({ app }: { app: App }) {
  const { t } = useTranslation();
  // ward keeps one policy for all the apps that share their users.
  const shared = (useQuery(appsQuery).data ?? []).filter((a) => a.poolId === app.poolId && a.appId !== app.appId).map((a) => a.name || a.appId);
  const form = useForm({ values: { identifiers: app.signUp, admission: app.admission } });
  const modes = [
    { value: "open", label: t("signIn.admissionOpen") },
    { value: "invite_only", label: t("apps.signUpInvite") },
    { value: "closed", label: t("signIn.admissionClosed") },
  ];
  return (
    <FormSection
      form={form}
      title={t("signIn.signUpTitle")}
      description={t(app.admission ? "signIn.admissionHint" : app.signUp.length === 0 ? "signIn.signUpClosed" : "signIn.signUpHint")}
      ask={(v) => v.admission !== app.admission ? {
        description: t(shared.length ? "signIn.admissionConfirmShared" : "signIn.admissionConfirm", { mode: modes.find((m) => m.value === v.admission)?.label, apps: shared.join(t("common.listComma")) }),
        confirmLabel: t("common.save"),
      } : undefined}
      onSubmit={(v) => api.post(appPath(app.appId, ":setSignUp"), signUpRequest(app, v.identifiers, v.admission))}
    >
      {app.admission && (
        <FormField control={form.control} name="admission" label={t("signIn.admission")} description={t("signIn.identifierHint")}>
          {(field) => <SelectDropdown id={field.id} items={modes} value={field.value} onChange={field.onChange} />}
        </FormField>
      )}
      <FormField control={form.control} name="identifiers">
        {(field) => (
          <CheckList
            value={field.value}
            onChange={field.onChange}
            items={[
              { value: "email", label: t("users.email") },
              { value: "username", label: t("users.username"), hint: t("signIn.usernameHint") },
              { value: "phone", label: t("users.phone"), hint: t("signIn.phoneHint") },
            ]}
          />
        )}
      </FormField>
    </FormSection>
  );
}

// useConsoleLoses asks before addresses go from the app that this console itself
// signs in at: one opened there would no longer get in, or reach ward to undo it.
function useConsoleLoses(app: App, question: "signIn.redirectGone" | "signIn.originGone") {
  const { t } = useTranslation();
  const { config } = useSession();
  return (had: string[], next: string[]) => {
    const gone = had.filter((x) => !next.includes(x));
    return app.appId === config.client_id && gone.length ? { description: t(question, { gone: gone.join(t("common.listComma")) }), confirmLabel: t("common.save") } : undefined;
  };
}

function Redirects({ app }: { app: App }) {
  const { t } = useTranslation();
  const loses = useConsoleLoses(app, "signIn.redirectGone");
  const form = useForm({ values: { redirect: app.redirectUris.join("\n"), logout: app.postLogoutRedirectUris.join("\n") } });
  return (
    <FormSection form={form} title={t("signIn.redirectTitle")} description={t("signIn.redirectHint")} ask={(v) => loses(app.redirectUris, lines(v.redirect))} onSubmit={(v) => api.post(appPath(app.appId, ":setRedirectURIs"), { redirectUris: lines(v.redirect), postLogoutRedirectUris: lines(v.logout) })}>
      <div className="flex flex-wrap items-center gap-x-3 text-sm">
        <span className="text-muted-foreground">{t("providers.clientId")}</span>
        <Copyable value={app.appId} />
      </div>
      <FormField control={form.control} name="redirect" label={t("signIn.redirect")} description={t("signIn.onePerLine")}>
        {(field) => <Lines {...field} placeholder="https://app.example.com/callback" />}
      </FormField>
      <FormField control={form.control} name="logout" label={t("signIn.logout")}>
        {(field) => <Lines {...field} placeholder="https://app.example.com/" />}
      </FormField>
    </FormSection>
  );
}

function Origins({ app }: { app: App }) {
  const { t } = useTranslation();
  const loses = useConsoleLoses(app, "signIn.originGone");
  const form = useForm({ values: { origins: app.allowedOrigins.join("\n") } });
  return (
    <FormSection form={form} title={t("signIn.originsTitle")} description={t("signIn.originsHint")} ask={(v) => loses(app.allowedOrigins, lines(v.origins))} onSubmit={(v) => api.post(appPath(app.appId, ":setAllowedOrigins"), { allowedOrigins: lines(v.origins) })}>
      <FormField control={form.control} name="origins" label={t("signIn.origins")} description={t("signIn.onePerLine")}>
        {(field) => <Lines {...field} placeholder="https://app.example.com" />}
      </FormField>
    </FormSection>
  );
}

function Passkeys({ app }: { app: App }) {
  const { t } = useTranslation();
  const warn = useConsoleWays();
  const ask = ({ rpId }: { rpId: string }) => {
    const description = warn(app, { ...app, passkeyRpId: rpId.trim() });
    return description ? { description, confirmLabel: t("common.save") } : undefined;
  };
  const form = useForm({ values: { rpId: app.passkeyRpId, origins: app.passkeyOrigins.join("\n") } });
  return (
    <FormSection form={form} title={t("signIn.passkeys")} description={t("signIn.passkeysHint")} ask={ask} onSubmit={(v) => api.post(appPath(app.appId, ":setPasskeys"), { rpId: v.rpId.trim(), origins: lines(v.origins) })}>
      <FormField control={form.control} name="rpId" label={t("signIn.rpId")} description={t("signIn.rpIdHint")}>
        {(field) => <Input {...field} placeholder="example.com" />}
      </FormField>
      <FormField control={form.control} name="origins" label={t("signIn.passkeyOrigins")} description={t("signIn.passkeyOriginsHint")}>
        {(field) => <Lines {...field} placeholder="https://app.example.com" />}
      </FormField>
    </FormSection>
  );
}

// AnotherDevice turns on signing in by approving it where one is signed in. The
// app has to show the code and ask for the approval, so it is off by default.
function AnotherDevice({ app }: { app: App }) {
  const { t } = useTranslation();
  const id = useId();
  const form = useForm({ values: { enabled: app.deviceLogin ?? false } });
  return (
    <FormSection form={form} title={t("signIn.device")} description={t("signIn.deviceHint")} onSubmit={(v) => api.post(appPath(app.appId, ":setDeviceLogin"), v)}>
      <Controller
        control={form.control}
        name="enabled"
        render={({ field }) => (
          <Field orientation="horizontal" className="justify-between gap-6">
            <FieldContent>
              <FieldLabel htmlFor={id}>{t("signIn.deviceAllow")}</FieldLabel>
              <FieldDescription id={`${id}-hint`}>{t(app.deviceLogin === undefined ? "signIn.deviceMissing" : "signIn.deviceAllowHint")}</FieldDescription>
            </FieldContent>
            <Switch id={id} ref={field.ref} aria-describedby={`${id}-hint`} disabled={app.deviceLogin === undefined} checked={field.value} onCheckedChange={field.onChange} onBlur={field.onBlur} />
          </Field>
        )}
      />
    </FormSection>
  );
}

const platforms = ["ios", "android", "macos", "windows", "web", "other"] as const;

function Policy({ app }: { app: App }) {
  const { t } = useTranslation();
  const rules = Object.fromEntries((app.loginPolicy?.platformRules ?? []).map((r) => [r.platform, r.conflict]));
  const form = useForm({
    resolver: zodResolver(z.object({ max: whole(1000), rules: z.record(z.string(), z.string()) })),
    values: { max: app.loginPolicy?.maxSessions ? String(app.loginPolicy.maxSessions) : "", rules: Object.fromEntries(platforms.map((p) => [p, rules[p] ?? "allow"])) as Record<string, string> },
  });
  const choices = (["allow", "replace", "reject"] as const).map((c) => ({ value: c, icon: optionIcon({ allow: CircleCheck, replace: RefreshCw, reject: Ban }[c]), label: t(`signIn.conflict.${c}`) }));
  return (
    <FormSection
      form={form}
      title={t("signIn.policyTitle")}
      description={t("signIn.policyHint")}
      onSubmit={(v) => api.post(appPath(app.appId, ":setLoginPolicy"), { maxSessions: v.max ?? 0, platformRules: Object.entries(v.rules).filter(([, conflict]) => conflict !== "allow").map(([platform, conflict]) => ({ platform, conflict })) })}
    >
      <FormField control={form.control} name="max" label={t("signIn.maxSessions")}>
        {(field) => <Input {...field} inputMode="numeric" placeholder={t("signIn.unlimited")} />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        {platforms.map((p) => (
          <FormField key={p} control={form.control} name={`rules.${p}`} label={t(`signIn.platforms.${p}`)}>
            {(field) => <SelectDropdown id={field.id} items={choices} value={field.value} onChange={field.onChange} />}
          </FormField>
        ))}
      </div>
    </FormSection>
  );
}

function Lines(props: React.ComponentProps<typeof Textarea>) {
  return <Textarea {...props} spellCheck={false} className="min-h-20 font-mono" />;
}
