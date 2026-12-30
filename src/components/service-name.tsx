import { useTranslation } from "react-i18next";

import { showServiceCode } from "@/lib/text";
import type { Service } from "@/services";

// ServiceName is what a service is for, with its icon and its own name.
export function ServiceName({ service: { name, icon: Icon } }: { service: Service }) {
  const { i18n, t } = useTranslation();
  const localizedName = t(`services.${name}.name`);
  const showCode = showServiceCode(i18n);

  return (
    <span className="flex items-center gap-2.5" title={showCode ? `${localizedName} (${name})` : localizedName}>
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-wash text-brand-ink" aria-hidden="true">
        <Icon className="size-4" />
      </span>
      <span>{localizedName}</span>
      {showCode && <span className="text-xs font-normal text-muted-foreground">{name}</span>}
    </span>
  );
}
