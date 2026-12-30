import { useTranslation } from "react-i18next";
import { Disclosure } from "@luminyra/console/ui/disclosure";

// Raw keeps mast's own words at hand under the console's, for whoever looks
// into it or reports it.
export function Raw({ children, className }: { children: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <Disclosure className={className} summary={t("errors.raw")}>
      <code className="mt-1 block max-h-40 overflow-auto rounded-md bg-muted px-2 py-1.5 font-mono text-xs break-words whitespace-pre-wrap text-foreground">{children}</code>
    </Disclosure>
  );
}
