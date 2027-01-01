import { zodResolver } from "@hookform/resolvers/zod";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Textarea } from "@luminyra/console/ui/textarea";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { api, appPath, enc, nameOf, type User } from "@/lib/api";
import { endAfter } from "@/lib/disabling";

// useTerms are for how long a user may be disabled: some days, or until an
// operator enables them.
export function useTerms() {
  const { t } = useTranslation();
  return [...[1, 3, 7, 30, 90].map((days) => ({ value: String(days), label: t("users.days", { count: days }) })), { value: "open", label: t("users.untilEnabled") }];
}

// disable has ward disable a user for a term of useTerms.
export const disable = (app: string, user: string, term: string, reason: string) => api.post(appPath(app, `/users/${enc(user)}:disable`), { reason, endTime: endAfter(term) });

const schema = z.object({ term: z.string(), reason: z.string().trim().max(500) });
const blank = { term: "open", reason: "" };

// DisableUser asks for how long and why a user is disabled. Without a user it
// is closed.
export function DisableUser({ app, user, onClose }: { app: string; user: User | null; onClose: () => void }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: blank });
  const close = () => {
    onClose();
    form.reset(blank);
  };
  return (
    <FormDialog
      form={form}
      open={user !== null}
      onOpenChange={(open) => !open && close()}
      title={t("users.disableTitle")}
      description={t("users.disableConfirm", { name: user ? nameOf(user) : "" })}
      submitLabel={t("common.disable")}
      done={t("users.disabledDone")}
      destructive
      onSubmit={(v) => disable(app, user!.userId, v.term, v.reason)}
    >
      <FormField control={form.control} name="term" label={t("users.term")}>
        {({ id, value, onChange }) => <SelectDropdown id={id} value={value} onChange={onChange} items={terms} />}
      </FormField>
      <FormField control={form.control} name="reason" label={t("users.disableReason")} description={t("users.disableReasonHint")}>
        {(field) => <Textarea {...field} rows={3} maxLength={500} />}
      </FormField>
    </FormDialog>
  );
}
