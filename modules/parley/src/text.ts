import { useTranslation } from "react-i18next";

// useText picks between the two languages of this module's own texts.
export function useText() {
  const zh = useTranslation().i18n.language.startsWith("zh");
  return (chinese: string, english: string) => (zh ? chinese : english);
}
