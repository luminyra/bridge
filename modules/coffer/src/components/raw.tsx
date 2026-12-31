import { Disclosure } from "@luminyra/console/ui/disclosure";
import { useTranslation } from "react-i18next";

import { ApiError } from "@/lib/api";

// Raw keeps the exact words of coffer, which are in English, under what the
// console says of them.
function Raw({ children }: { children: string }) {
  const { t } = useTranslation();
  return (
    <Disclosure className="group/raw mt-1.5 w-full min-w-0 text-xs" summary={t("common.raw")}>
      <pre className="mt-1.5 max-h-48 overflow-y-auto rounded-md bg-muted px-2.5 py-2 font-mono break-words whitespace-pre-wrap text-foreground">{children}</pre>
    </Disclosure>
  );
}

export const errorAction = (error: Error) => error instanceof ApiError && error.detail && error.detail !== error.message && <Raw>{error.detail}</Raw>;
