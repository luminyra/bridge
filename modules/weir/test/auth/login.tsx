import { zodResolver } from "@hookform/resolvers/zod";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { FormField } from "@luminyra/console/form-field";
import { entryButton, entryInput, entryOther, EntryPage } from "@luminyra/console/entry-page";
import { Button } from "@luminyra/console/ui/button";
import { Field, FieldGroup, FieldLabel } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { Spinner } from "@luminyra/console/ui/spinner";
import { Switch } from "@luminyra/console/ui/switch";
import { KeyRound, LogIn } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

const schema = z.object({
  token: z.string().trim(),
  remember: z.boolean(),
});

export type Credentials = z.output<typeof schema>;

type Mode = "ward" | "key";

const ways = {
  ward: { icon: LogIn, label: "login.withWard" },
  key: { icon: KeyRound, label: "login.byKey" },
} as const;

// Login shows without ward, or when a sign-in there did not work out or was
// passed by. It signs in at ward when weir names one, or with a key, which every
// weir takes: it is how the first admin gets in.
export function Login({ ward, loading, error, pending, wardPending, onSubmit, onWard }: { ward: boolean; loading: boolean; error?: string; pending: boolean; wardPending: boolean; onSubmit: (credentials: Credentials) => void; onWard: () => void }) {
  const { t } = useTranslation();
  const modes: Mode[] = [...(ward ? (["ward"] as const) : []), "key"];
  const [picked, setPicked] = useState<Mode | null>(null);
  const mode = picked && modes.includes(picked) ? picked : modes[0];
  const form = useForm({ resolver: zodResolver(schema.refine((v) => !!v.token, { path: ["token"], message: t("login.required") })), defaultValues: { token: "", remember: false } });
  return (
    <EntryPage title={t("login.title")} hint={t(mode === "ward" ? "login.wardHint" : "login.description")} pitch={t("login.pitch")}>
      <form noValidate className="w-full" onSubmit={form.handleSubmit(onSubmit)}>
        {loading ? (
          <Skeleton className="h-13 w-full rounded-xl bg-white/20" />
        ) : (
          <FieldGroup className="gap-5">
            {mode === "key" && (
              <FormField control={form.control} name="token" label={t("login.token")}>
                {(field) => <Input {...field} className={entryInput} type="password" autoComplete="current-password" autoFocus placeholder="weir_…" />}
              </FormField>
            )}
            {mode === "key" && (
              <FormField control={form.control} name="remember">
                {({ value, onChange, id }) => (
                  <Field orientation="horizontal">
                    <Switch id={id} checked={value} onCheckedChange={onChange} />
                    <FieldLabel htmlFor={id}>{t("login.remember")}</FieldLabel>
                  </Field>
                )}
              </FormField>
            )}
            <ErrorAlert error={error} />
            {mode === "ward" ? (
              <Button className={entryButton} type="button" autoFocus disabled={wardPending} onClick={onWard}>
                {wardPending ? <Spinner data-icon="inline-start" /> : <LogIn data-icon="inline-start" />}
                {t("login.withWard")}
              </Button>
            ) : (
              <Button className={entryButton} type="submit" disabled={pending}>
                {pending ? <Spinner data-icon="inline-start" /> : <LogIn data-icon="inline-start" />}
                {t("login.submit")}
              </Button>
            )}
            {modes
              .filter((m) => m !== mode)
              .map((m) => {
                const { icon: Icon, label } = ways[m];
                return (
                  <Button key={m} variant="outline" className={entryOther} type="button" disabled={pending || wardPending} onClick={() => { form.reset(); setPicked(m); }}>
                    <Icon data-icon="inline-start" />
                    {t(label)}
                  </Button>
                );
              })}
          </FieldGroup>
        )}
      </form>
    </EntryPage>
  );
}
