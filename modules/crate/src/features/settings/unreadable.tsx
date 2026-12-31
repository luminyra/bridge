import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { Button } from "@luminyra/console/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Raw } from "@/components/raw";
import { Trouble } from "@/components/trouble";
import { useMaySet } from "@/context/session";
import { useSaveApp } from "@/hooks/use-save-app";
import type { AppSettings } from "@/lib/api";
import { pendingPurposesQuery } from "@/lib/queries";
import type { Held } from "@/lib/usage";

import { RestoreButton } from "./restore";

// Unreadable says that the database has settings that crate cannot use, and what
// it does meanwhile. Saving writes over them with those that are shown. While
// the app is stopped there are none, and what has files must be named again.
export function Unreadable({ settings: s, held }: { settings: AppSettings; held?: Held[] }) {
  const { t } = useTranslation();
  const maySet = useMaySet();
  const save = useSaveApp();
  const app = s.app.appId;
  const pending = useQuery({ ...pendingPurposesQuery(app), enabled: maySet && !!s.app.stopped });
  const lacking = [...(held ?? []), ...(pending.data ?? []).filter((purpose) => !held?.some((h) => h.purpose === purpose)).map((purpose) => ({ app, purpose, files: 0, bytes: 0, configured: false }))];
  return (
    <Trouble title={t("appSettings.problem")}>
      <p>{t(s.app.stopped ? "appSettings.stopped" : "appSettings.kept")}</p>
      <Raw>{s.app.problem}</Raw>
      {maySet && held && !pending.isLoading && (s.app.stopped && lacking.length > 0 ? (
        <RestoreButton app={app} held={lacking} label={t("appSettings.repair")} />
      ) : (
        <ConfirmDialog
          trigger={<Button size="sm" variant="outline">{t("appSettings.repair")}</Button>}
          tone="default"
          title={t("appSettings.repairTitle")}
          description={t(s.app.stopped ? "appSettings.repairEmpty" : "appSettings.repairKept")}
          confirmLabel={t("common.save")}
          done={t("common.saved")}
          onConfirm={() => save(s, {})}
        />
      ))}
    </Trouble>
  );
}
