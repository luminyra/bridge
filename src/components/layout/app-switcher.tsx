import { AppAudienceSwitch } from "@luminyra/console/app-audience";
import { AppMark } from "@luminyra/console/app-mark";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@luminyra/console/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@luminyra/console/ui/popover";
import { Link } from "@tanstack/react-router";
import { ChevronDown, CircleAlert, Layers } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ServiceName } from "@/components/service-name";
import { useApps } from "@/context/apps";
import { useServices } from "@/context/services";
import { useGo } from "@/hooks/use-go";
import { matchingApps } from "@/lib/app-search";
import { matchingServices } from "@/lib/navigation";

// Registered apps change the selected scope. Service entries open a console
// through the shared history without selecting its OAuth registration.
export function AppSwitcher() {
  const { t } = useTranslation();
  const { registrations, audience, setAudience, loading, app, current, choose, error } = useApps();
  const services = useServices();
  const go = useGo();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const change = (next: boolean) => { setOpen(next); if (!next) setQuery(""); };
  const pick = (id: string) => { change(false); choose(id); };
  const internal = audience === "internal";
  const serviceRows = internal ? matchingServices(services, query) : [];
  const appRows = matchingApps(registrations, query);
  const every = !internal && (!query.trim() || t("apps.every").toLowerCase().includes(query.trim().toLowerCase()));
  const hasChoices = registrations.length > 0 || (internal && services.length > 0);
  const searchLabel = t(internal ? "apps.searchInternal" : "apps.searchBy");
  // One that ward does not know has no name.
  const name = current?.name ?? (app || t("apps.every"));
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger aria-label={t("apps.switch", { name })} aria-description={error?.message} title={error?.message} className="flex h-8 max-w-full items-center gap-1.5 rounded-md border bg-card px-2 text-sm outline-ring hover:bg-muted focus-visible:outline-2">
        <span className="hidden whitespace-nowrap text-xs text-muted-foreground lg:inline">{t("apps.scope")} ·</span>
        {app ? <AppMark key={app} id={app} name={name} icon={current?.iconUrl} size="xs" beside /> : <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        <span className="min-w-0 truncate font-medium">{name}</span>
        {error && <CircleAlert className="size-4 text-destructive" />}
        <ChevronDown className="size-4 shrink-0 text-sidebar-muted" />
      </PopoverTrigger>
      <PopoverContent initialFocus={input} align="start" aria-label={t("apps.title")} className="max-w-[calc(100vw-1rem)] gap-0 p-0">
        {error && <div className="border-b p-2 text-sm">
          <p role="alert" className="text-destructive">{error.message}</p>
          <Link to="/apps" className="text-link" onClick={() => change(false)}>{t("apps.title")}</Link>
        </div>}
        <div className="border-b p-2">
          <AppAudienceSwitch value={audience} onChange={value => { setAudience(value); setQuery(""); input.current?.focus(); }} />
        </div>
        <Command shouldFilter={false} label={searchLabel}>
          <CommandInput ref={input} value={query} onValueChange={setQuery} placeholder={searchLabel} aria-label={searchLabel} />
          {loading && <p role="status" className="px-2 py-1 text-xs text-muted-foreground">{t("common.loading")}</p>}
          {!loading && !hasChoices && !error && <p role="status" className="px-2 py-3 text-sm text-muted-foreground">{t(internal ? "appAudience.noInternal" : "appAudience.noExternal")}</p>}
          <CommandList>
            {hasChoices && <CommandEmpty>{t("common.noMatches")}</CommandEmpty>}
            {serviceRows.length > 0 && <CommandGroup heading={t("apps.serviceConsoles")}>
              {serviceRows.map(service => <CommandItem key={service.name} value={"service " + service.name} onSelect={() => { change(false); go("/" + service.name); }}>
                <span className="min-w-0">
                  <ServiceName service={service} />
                  {service.standing === "apart" && <small className="ml-9 block text-muted-foreground">{t("services.signIn")}</small>}
                  {service.standing === "asking" && <small className="ml-9 block text-muted-foreground">{t("common.loading")}</small>}
                  {service.error && <small className="ml-9 block break-words text-destructive">{service.error.message}</small>}
                </span>
              </CommandItem>)}
            </CommandGroup>}
            {(every || appRows.length > 0) && <CommandGroup heading={internal ? t("apps.internalRegistrations") : undefined}>
              {every && <CommandItem value="all" data-checked={!app} onSelect={() => pick("")}><Layers />{t("apps.every")}</CommandItem>}
              {appRows.map((a) => <CommandItem key={a.appId} value={"app " + a.appId} aria-label={a.name} data-checked={a.appId === app} onSelect={() => pick(a.appId)}>
                <AppMark id={a.appId} name={a.name} icon={a.iconUrl} size="xs" beside />
                <span className="flex min-w-0 flex-1 flex-col"><span className="truncate">{a.name}</span><small className="truncate font-mono text-muted-foreground">{a.appId}</small></span>
              </CommandItem>)}
            </CommandGroup>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
