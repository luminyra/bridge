import { Badge } from "@luminyra/console/ui/badge";
import { cn } from "cn";
import { useTranslation } from "react-i18next";

import { UserName } from "@/components/user-name";
import { useSession } from "@/context/session";
import type { ReportCase } from "@/lib/api";

// useKind names what a user is reported for. An app names its kinds itself: one
// that the console does not know is shown as the app writes it.
export function useKind() {
  const { t, i18n } = useTranslation();
  return (kind: string) => (i18n.exists(`reports.kinds.${kind}`) ? t(`reports.kinds.${kind}` as "reports.kinds.spam") : kind.replaceAll("_", " "));
}

// Kinds are what a case is for, each with how often if there are several.
export function Kinds({ kinds, className }: { kinds: ReportCase["kinds"]; className?: string }) {
  const named = useKind();
  return (
    <span className={cn("inline-flex flex-wrap gap-1.5", className)}>
      {kinds.map((k) => (
        <span key={k.kind} className="inline-flex h-6 items-center gap-1.5 rounded-md bg-muted px-2 text-xs font-medium whitespace-nowrap">
          {named(k.kind)}
          {kinds.length > 1 && <span className="text-muted-foreground tabular-nums">{k.count}</span>}
        </span>
      ))}
    </span>
  );
}

// Outcome is how a case ended, or that it waits.
export function Outcome({ of: c }: { of: ReportCase }) {
  const { t } = useTranslation();
  if (!c.settleTime) return <Badge variant="warning">{t("reports.open")}</Badge>;
  return c.upheld ? <Badge variant="destructive">{t("reports.upheld")}</Badge> : <Badge variant="secondary">{t("reports.dismissed")}</Badge>;
}

// SettledBy is the operator who ended a case, a user of the console's app.
export function SettledBy({ of: c }: { of: ReportCase }) {
  const { t } = useTranslation();
  const { config } = useSession();
  return c.operatorId ? <UserName app={config.client_id} id={c.operatorId} bare /> : <>{t("settings.byToken")}</>;
}
