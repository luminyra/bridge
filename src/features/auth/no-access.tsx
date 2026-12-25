import { entryButton, EntryPage } from "@luminyra/console/entry-page";
import { Button } from "@luminyra/console/ui/button";
import { LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useSession } from "@/context/session";

// NoAccess is what somebody sees whom every service turned away.
export function NoAccess() {
  const { t } = useTranslation();
  const { signOut } = useSession();
  return (
    <EntryPage title={t("noAccess.title")} hint={t("noAccess.description")}>
      <Button className={entryButton} onClick={signOut}>
        <LogOut data-icon="inline-start" />
        {t("nav.signOut")}
      </Button>
    </EntryPage>
  );
}
