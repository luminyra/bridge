import { useTranslation } from "react-i18next";

import type { AppAudience } from "./lib/app-audience";
import { Segmented } from "./segmented";

export { type AppAudience, wardConsoleAppId } from "./lib/app-audience";

export function AppAudienceSwitch({ value, onChange }: { value: AppAudience; onChange: (value: AppAudience) => void }) {
  const { t } = useTranslation();
  return <Segmented size="sm" label={t("appAudience.label")} items={[
    { value: "external", label: t("appAudience.external") },
    { value: "internal", label: t("appAudience.internal") },
  ]} value={value} onChange={onChange} />;
}
