import { useTranslation } from "react-i18next";

import type { Service } from "@/services";

// ServiceName is what a service is for, with its icon and its own name.
export function ServiceName({ service: { name, icon: Icon } }: { service: Service }) {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-wash text-brand-ink" aria-hidden="true">
        <Icon className="size-4" />
      </span>
      {t(`services.${name}.name`)}
      <span className="text-xs font-normal text-muted-foreground">{name}</span>
    </span>
  );
}
