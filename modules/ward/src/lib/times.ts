import { z } from "zod";

import { i18n } from "./text.ts";

// Times as ward writes them, such as "3600s", and as somebody types them: a
// number of minutes, hours or days.

export const units = { minute: 60, hour: 3600, day: 86_400 } as const;
export type Unit = keyof typeof units;

export const secondsOf = (duration: string | undefined) => Number.parseFloat(duration ?? "") || 0;

// typed writes a duration in the unit.
export const typed = (duration: string | undefined, unit: Unit) => String(secondsOf(duration) / units[unit]);

// time reads a number of the unit, from least to most of it, as a duration. It
// takes fractions, such as half a day, that come to whole minutes. between says
// what the bounds are, if not in the unit.
export const time = (unit: Unit, least: number, most: number, between = () => i18n.t("forms.between", { least, most })) =>
  z
    .string()
    .trim()
    .transform((v) => (/^\d+(\.\d+)?$/.test(v) ? Number(v) * units[unit] : Number.NaN))
    .refine((n) => n >= least * units[unit] && n <= most * units[unit], { error: between })
    .refine((n) => Number.isNaN(n) || Math.abs(n / 60 - Math.round(n / 60)) < 1e-6, { error: () => i18n.t("forms.wholeMinutes") })
    .transform((n) => `${Math.round(n / 60) * 60}s`);

// count is a whole number from least to most.
export const count = (least: number, most: number) =>
  z
    .string()
    .trim()
    .transform((v) => (/^\d+$/.test(v) ? Number(v) : Number.NaN))
    .refine((n) => n >= least && n <= most, { error: () => i18n.t("forms.between", { least, most }) });
