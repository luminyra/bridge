import { AppMark } from "@luminyra/console/app-mark";
import { switcherTrigger } from "@luminyra/console/sidebar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@luminyra/console/ui/dropdown-menu";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { Check, ChevronsUpDown, Layers } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";

// AppSwitcher picks the app that the pages of every service are about, or
// every app.
export function AppSwitcher() {
  const { t } = useTranslation();
  const { list, loading, app, current, choose } = useApps();
  if (loading) return <Skeleton className="h-10 w-full rounded-lg" />;
  if (!list.length) return null;
  const every = (
    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
      <Layers className="size-4" />
    </span>
  );
  // One that ward does not know has no name.
  const name = current?.name ?? (app || t("apps.every"));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={t("apps.switch", { name })} className={switcherTrigger}>
        {app ? <AppMark id={app} name={name} icon={current?.iconUrl} size="sm" beside /> : every}
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-sidebar-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 min-w-56">
        <DropdownMenuItem onClick={() => choose("")}>
          <Layers />
          {t("apps.every")}
          {!app && <Check className="ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("apps.title")}</DropdownMenuLabel>
          {list.map((a) => (
            <DropdownMenuItem key={a.appId} onClick={() => choose(a.appId)}>
              <AppMark id={a.appId} name={a.name} icon={a.iconUrl} size="xs" beside />
              <span className="truncate">{a.name}</span>
              {a.appId === app && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
