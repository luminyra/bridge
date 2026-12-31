import type { TFunction } from "i18next";
import { z } from "zod";

import { durationPattern, filled, namePattern, num, type Obj, referencePattern, signedDurationPattern } from "@/lib/spec";

// The checks the editors make before sending, in the user's language;
// the control plane checks the rest and says what it finds.

export const nameField = (t: TFunction) =>
  z
    .string()
    .trim()
    .min(1, t("form.required"))
    .max(128)
    .regex(namePattern, t("form.name"));

export const duration = (t: TFunction, pattern = durationPattern) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || pattern.test(v), t("form.duration"));

export const signedDuration = (t: TFunction) => duration(t, signedDurationPattern);

export const number = (t: TFunction) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (num(v) !== undefined && num(v)! >= 0), t("form.number"));

export const reference = (t: TFunction) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || referencePattern.test(v), t("form.reference"));

// complete reports the rows of a list that say something but lack their key,
// which would otherwise be left out without a word.
export function complete(t: TFunction, ctx: z.RefinementCtx, list: string, key: string, rows: Obj[]) {
  rows.forEach((row, i) => {
    if (!row[key] && filled(row)) ctx.addIssue({ code: "custom", path: [list, i, key], message: t("form.required") });
  });
}

export const listText = z.string();
