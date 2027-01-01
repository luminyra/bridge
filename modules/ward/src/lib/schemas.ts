import { z } from "zod";

import type { App } from "./api.ts";
import { validPicture, validPictureTemplate } from "./profile.ts";
import { i18n } from "./text.ts";

// Form fields hold text as typed; these schemas check it and turn it into
// the values the API takes. Their messages follow the console's language.

// required is text that may not be blank.
export const required = z
  .string()
  .trim()
  .min(1, { error: () => i18n.t("forms.required") });

// whole is a whole number up to max, or undefined when the field is empty.
export function whole(max = 2147483647) {
  return z
    .string()
    .trim()
    .regex(/^\d*$/, { error: () => i18n.t("forms.whole") })
    .transform((v) => (v === "" ? undefined : Number(v)))
    .refine((n) => n === undefined || n <= max, { error: () => i18n.t("forms.atMost", { max }) });
}

// url is an absolute URL, or empty.
export const url = z
  .string()
  .trim()
  .refine((v) => !v || URL.canParse(v), { error: () => i18n.t("forms.url") });

// passwordLength is the least that ward takes for a new password in the app.
// A ward that does not tell it asks for 12.
export const passwordLength = (app?: App) => app?.passwordPolicy?.minLength ?? 12;

// password is a new one of at least min characters; ward also refuses
// passwords known from breaches when it is set to.
export const password = (min: number) => z.string().min(min, { error: () => i18n.t("forms.password", { min }) });

export const picture = z.string().trim().refine(validPicture, { error: () => i18n.t("forms.picture") });
export const pictureTemplate = z.string().trim().refine(validPictureTemplate, { error: () => i18n.t("forms.pictureTemplate") });
