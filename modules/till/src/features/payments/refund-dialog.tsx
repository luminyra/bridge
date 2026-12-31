import { zodResolver } from "@hookform/resolvers/zod";
import { FormField } from "@luminyra/console/form-field";
import { Segmented } from "@luminyra/console/segmented";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Button } from "@luminyra/console/ui/button";
import { AmountInput } from "@/components/money";
import { Textarea } from "@luminyra/console/ui/textarea";
import { ChartPie, Circle, CircleDashed, Copy, ShieldAlert, Undo2, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { FormDialog } from "@/components/form-dialog";
import { useOnce } from "@/hooks/use-once";
import { api, ApiError, enc, type Payment, type Refund } from "@/lib/api";
import { decimal, money, parseAmount } from "@/lib/money";
import { amountIssue, reason } from "@/lib/schemas";

const none = "none";

// RefundDialog refunds what is left of a payment, or part of it, after the
// operator has seen once more how much goes back.
export function RefundDialog({ payment: p, refundable }: { payment: Payment; refundable: number }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const once = useOnce();
  const schema = useMemo(
    () =>
      z
        .object({ extent: z.enum(["full", "part"]), amount: z.string(), category: z.string(), reason })
        .superRefine((v, ctx) => {
          const issue = v.extent === "part" && amountIssue(v.amount, p.currency, refundable);
          if (issue) ctx.addIssue({ code: "custom", path: ["amount"], message: issue });
        })
        .transform((v) => ({ amount: v.extent === "full" ? refundable : parseAmount(v.amount, p.currency)!, category: v.category === none ? "" : v.category, reason: v.reason })),
    [p.currency, refundable],
  );
  const blank = { extent: "full" as const, amount: "", category: none, reason: "" };
  const form = useForm({ resolver: zodResolver(schema), defaultValues: blank });
  const extent = useWatch({ control: form.control, name: "extent" });
  const left = money(refundable, p.currency, i18n.resolvedLanguage);
  return (
    <FormDialog
      form={form}
      trigger={
        <Button variant="outline">
          <Undo2 data-icon="inline-start" />
          {t("refund.open")}
        </Button>
      }
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset(blank);
        setOpen(next);
      }}
      title={t("refund.title")}
      description={t("refund.description", { amount: left })}
      submitLabel={t("common.continue")}
      destructive
      review={(v) => {
        const amount = money(v.amount, p.currency, i18n.resolvedLanguage);
        return { text: t(p.purpose === "top_up" ? "refund.reviewCredit" : "refund.review", { amount, customer: p.customer_id }), confirmLabel: t("refund.confirm", { amount }) };
      }}
      done={t("refund.done")}
      onSubmit={async (v) => {
        const refund = await once.run((idempotency_key) => api.post<Refund>(`/v1/payments/${enc(p.id)}/refunds`, { ...v, idempotency_key }));
        // The provider's refusal is a refund that failed, not an error of till's.
        if (refund.status === "failed" || refund.status === "canceled") throw new ApiError(0, "", t("refund.refused"), refund.failure_reason);
      }}
    >
      <FormField control={form.control} name="extent" label={t("refund.extent")}>
        {(field) => (
          <Segmented
            className="[&>button]:flex-1"
            label={t("refund.extent")}
            value={field.value}
            onChange={field.onChange}
            items={[
              { value: "full", icon: <Circle />, label: t("refund.full", { amount: left }) },
              { value: "part", icon: <ChartPie />, label: t("refund.part") },
            ]}
          />
        )}
      </FormField>
      {extent === "part" && (
        <FormField control={form.control} name="amount" label={t("common.amount")}>
          {(field) => <AmountInput {...field} currency={p.currency} placeholder={decimal(refundable, p.currency)} />}
        </FormField>
      )}
      <FormField control={form.control} name="category" label={t("refund.category")} description={t("refund.categoryHint")}>
        {(field) => <SelectDropdown {...field} items={[
          { value: none, icon: <CircleDashed />, label: t("refund.categories.none") },
          { value: "requested_by_customer", icon: <UserRound />, label: t("refund.categories.requested_by_customer") },
          { value: "duplicate", icon: <Copy />, label: t("refund.categories.duplicate") },
          { value: "fraudulent", icon: <ShieldAlert />, label: t("refund.categories.fraudulent") },
        ]} />}
      </FormField>
      <FormField control={form.control} name="reason" label={t("common.reason")} description={t("common.reasonHint")}>
        {(field) => <Textarea {...field} rows={3} maxLength={500} />}
      </FormField>
    </FormDialog>
  );
}
