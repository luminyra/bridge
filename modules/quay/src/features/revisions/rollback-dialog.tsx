import { zodResolver } from "@hookform/resolvers/zod";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { Alert, AlertDescription } from "@luminyra/console/ui/alert";
import { Checkbox } from "@luminyra/console/ui/checkbox";
import { Field, FieldLabel } from "@luminyra/console/ui/field";
import { when } from "@luminyra/console/lib/format";
import { Input } from "@luminyra/console/ui/input";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type ReactElement, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import { ChangeBadge } from "@/components/badges";
import { api, ApiError, type Revision, type RevisionDiff } from "@/lib/api";
import { draftQuery } from "@/lib/queries";
import { reviewed } from "@/lib/reviewed";

const rollbackSchema = z.object({ message: z.string().trim(), force: z.boolean() });

// RollbackDialog publishes a revision again as a new one, after showing what
// that changes against the active one. It goes ahead only while that one is
// still active.
export function RollbackDialog({ number, active, trigger }: { number: number; active: number; trigger: ReactElement }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  // against is the active revision as the dialog opened.
  const [against, setAgainst] = useState(active);
  const draft = useQuery({ ...draftQuery, enabled: open });
  const diff = useQuery({ queryKey: ["revision-diff", number, against], queryFn: () => api.get<RevisionDiff>(`/v1/revisions/${number}/diff`, { against }), enabled: open, staleTime: Infinity });
  const changes = diff.data?.changes ?? [];
  const form = useForm({ resolver: zodResolver(rollbackSchema), defaultValues: { message: "", force: false } });
  const force = useWatch({ control: form.control, name: "force" });
  const unpublished = dirty || (draft.data?.changes.length ?? 0) > 0;
  return (
    <FormDialog
      form={form}
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset({ message: "", force: false });
          setDirty(false);
          setAgainst(active);
        }
        setOpen(next);
      }}
      trigger={trigger}
      title={t("revisions.rollbackTitle", { number })}
      description={t("revisions.rollbackNote", { number })}
      submitLabel={t("revisions.rollback")}
      destructive={unpublished && force}
      // Nothing to submit before what it changes is there to be read.
      readOnly={!diff.data}
      done={null}
      onSubmit={async ({ message, force }) => {
        try {
          await reviewed(async () => {
            // A control plane from before the parameter does not check it.
            if (active !== against) throw new ApiError(409, t("errors.ACTIVE_CHANGED"), [], "ACTIVE_CHANGED");
            const rev = await api.post<Revision>(`/v1/revisions/${number}/rollback?active=${against}`, { message: message || t("revisions.rollbackPlaceholder", { number }), force });
            toast.success(t("revisions.rolledBack", { number: rev.number }));
            if (rev.kept_out?.length) {
              toast.warning(t("revisions.keptOut", { count: rev.kept_out.length }), {
                duration: Infinity,
                closeButton: true,
                description: (
                  <ul>
                    {rev.kept_out.map((k) => (
                      <li key={`${k.provider}/${k.id}`} className="[overflow-wrap:anywhere]">
                        <span className="font-mono">
                          {k.provider}/{k.id}
                        </span>{" "}
                        ({k.subject}) · {k.expires_at ? t("revisions.keptExpiry", { at: when(k.expires_at) }) : t("revisions.keptRevoked")}
                      </li>
                    ))}
                  </ul>
                ),
              });
            }
            void navigate({ to: "/revisions/$number", params: { number: String(rev.number) } });
          });
        } catch (e) {
          if (e instanceof ApiError && e.reason === "UNPUBLISHED_CHANGES") {
            setDirty(true);
            throw new Error(t("revisions.dirty"));
          }
          throw e;
        }
      }}
    >
      {diff.data ? (
        <>
          {changes.length > 0 && (
            <div className="flex flex-col gap-1.5 text-sm">
              <p>{t("revisions.willChange", { count: changes.length })}</p>
              <ul className="max-h-44 divide-y overflow-y-auto rounded-lg border">
                {changes.map((c) => (
                  <li key={`${c.kind}/${c.name}`} className="flex items-center justify-between gap-3 px-3 py-1.5">
                    <span className="min-w-0 truncate">
                      <span className="text-muted-foreground">{t(`kinds.${c.kind}`)}</span> {c.name}
                    </span>
                    <ChangeBadge change={c.change} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <FormField control={form.control} name="message" label={t("revisions.message")} description={t("revisions.rollbackMessageNote", { number })}>
            {(field) => <Input {...field} placeholder={t("revisions.rollbackPlaceholder", { number })} />}
          </FormField>
          {unpublished && (
            <Alert className="border-warning/40 bg-waiting-wash">
              <AlertDescription className="flex flex-col gap-3">
                <span className="text-foreground">{t("revisions.dirtyNote", { count: draft.data?.changes.length ?? 0 })}</span>
                <FormField control={form.control} name="force">
                  {({ value, onChange, id }) => (
                    <Field orientation="horizontal">
                      <Checkbox id={id} checked={value} onCheckedChange={onChange} />
                      <FieldLabel htmlFor={id}>{t("revisions.force")}</FieldLabel>
                    </Field>
                  )}
                </FormField>
              </AlertDescription>
            </Alert>
          )}
        </>
      ) : diff.error ? (
        <ErrorAlert error={diff.error} />
      ) : (
        <Skeleton className="h-32 w-full" />
      )}
    </FormDialog>
  );
}
