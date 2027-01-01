import { zodResolver } from "@hookform/resolvers/zod";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Button } from "@luminyra/console/ui/button";
import { Textarea } from "@luminyra/console/ui/textarea";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useSession } from "@/context/session";
import { disable, useTerms } from "@/features/users/disable-user";
import { api, appPath, enc, nameOf, type ReportCase } from "@/lib/api";
import { required } from "@/lib/schemas";

const settle = (app: string, c: ReportCase, upheld: boolean, reason: string) => api.post(appPath(app, `/reportCases/${enc(c.caseId)}:settle`), { upheld, reason });

// Settle ends an open case either way.
export function Settle({ app, of: c }: { app: string; of: ReportCase }) {
  return (
    <>
      <Dismiss app={app} of={c} />
      <Uphold app={app} of={c} />
    </>
  );
}

function Dismiss({ app, of: c }: { app: string; of: ReportCase }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const form = useForm({ resolver: zodResolver(z.object({ reason: z.string().trim().max(500) })), defaultValues: { reason: "" } });
  return (
    <FormDialog
      form={form}
      trigger={<Button variant="outline">{t("reports.dismiss")}</Button>}
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset();
        setOpen(next);
      }}
      title={t("reports.dismissTitle")}
      description={t("reports.dismissHint", { name: nameOf(c.user) })}
      submitLabel={t("reports.dismiss")}
      done={t("reports.dismissed")}
      onSubmit={(v) => settle(app, c, false, v.reason)}
    >
      <FormField control={form.control} name="reason" label={t("reports.reasonOptional")} description={t("reports.reasonHint")}>
        {(field) => <Textarea {...field} rows={3} maxLength={500} />}
      </FormField>
    </FormDialog>
  );
}

// Uphold says that the reports are right, and may disable the user with it. The
// user is disabled first: if settling then fails, doing it again does no harm.
function Uphold({ app, of: c }: { app: string; of: ReportCase }) {
  const { t } = useTranslation();
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  const terms = [{ value: "none", label: t(c.user.disabled ? "reports.leaveDisabled" : "reports.leaveActive") }, ...useTerms()];
  const form = useForm({ resolver: zodResolver(z.object({ term: z.string(), reason: required.max(500) })), defaultValues: { term: "none", reason: "" } });
  const self = c.user.userId === me.userId;
  return (
    <FormDialog
      form={form}
      trigger={<Button>{t("reports.uphold")}</Button>}
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset();
        setOpen(next);
      }}
      title={t("reports.upholdTitle")}
      description={t("reports.upholdHint", { name: nameOf(c.user) })}
      submitLabel={t("reports.uphold")}
      done={t("reports.upheld")}
      onSubmit={async (v) => {
        if (v.term !== "none") await disable(app, c.user.userId, v.term, v.reason);
        await settle(app, c, true, v.reason);
      }}
    >
      <FormField control={form.control} name="term" label={t("users.term")} description={t("reports.termHint")}>
        {({ id, value, onChange }) => <SelectDropdown id={id} value={value} onChange={onChange} items={terms} disabled={self} />}
      </FormField>
      <FormField control={form.control} name="reason" label={t("reports.reason")} description={t("reports.reasonHint")}>
        {(field) => <Textarea {...field} rows={3} maxLength={500} />}
      </FormField>
    </FormDialog>
  );
}
