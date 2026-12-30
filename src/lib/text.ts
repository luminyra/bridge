import { createInstance } from "i18next";

// i18n has deck's own texts. Every console embedded here has its own.
export const i18n = createInstance();

// Localized service names are sufficient in the Chinese console.
export function showServiceCode(language: Pick<typeof i18n, "resolvedLanguage" | "language">): boolean {
  return !(language.resolvedLanguage ?? language.language)?.startsWith("zh");
}
