import { AppLookup } from "@luminyra/console/app-lookup";
import { isWeirAdmin } from "@luminyra/console/lib/weir-link";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import type { Kept } from "@/context/keepers";
import type { Shown } from "@/context/services";
import { isEnrollmentService, mayEnroll } from "@/lib/enrollment";
import { useGo } from "@/hooks/use-go";
import type { App } from "@/lib/ward-api";

// This shortcut only navigates. The destination checks current permissions,
// enrollment and the user's confirmation before making any change.
export function ServiceSetupPicker({ service, apps, keepers }: { service: Shown; apps: App[]; keepers: Kept[] }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const go = useGo();
  if (service.standing !== "open" || !apps.length) return null;
  const weir = service.name === "weir";
  const allowed = weir
    ? isWeirAdmin(cache.getQueryData<{ who?: Parameters<typeof isWeirAdmin>[0] }>(["who", "weir"])?.who)
    : isEnrollmentService(service.name) ? mayEnroll(service.name, cache.getQueryData<{who?: {canEnroll?: boolean;can_enroll?: boolean}}>(["who",service.name])?.who)
    : keepers.some(k => k.name === service.name && k.allowed);
  if (!allowed) return null;
  const label = t(weir ? "apps.configureForApp" : "apps.setUpForApp");
  return <div className="mt-2">
    <AppLookup items={apps} value="" triggerLabel={label} aria-label={label + " · " + t(`services.${service.name}.name`)}
      triggerClassName="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-brand-ink outline-ring hover:underline focus-visible:outline-2"
      onChange={id => go("/apps/" + encodeURIComponent(id) + "?setup=" + service.name)} />
  </div>;
}
