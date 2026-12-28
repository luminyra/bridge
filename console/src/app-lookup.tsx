import { ChevronsUpDown, X } from "lucide-react";
import { type Ref, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { AppMark } from "./app-mark";
import { type AppOption, findAppOptions, serviceAppOptions } from "./lib/app-options";
import { useHost } from "./lib/host";
import { Button } from "./ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type Field = { id?: string; value: string; onChange: (id: string) => void; disabled?: boolean;
  "aria-label"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string; ref?: Ref<HTMLElement>; };

// Search text is local to the popup. Only choosing an option commits its ID.
export function AppLookup({ items, allowClear, actions, triggerClassName, triggerLabel, value, onChange, ref, ...props }: Field & {
  items: readonly AppOption[]; allowClear?: boolean; triggerClassName?: string; triggerLabel?: string;
  actions?: { label: string; run: () => void }[];
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const selected = items.find(app => app.appId === value);
  const change = (next: boolean) => { setOpen(next); if (!next) setText(""); };
  return <div className="flex min-w-0 items-center gap-1">
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger {...props} ref={ref as Ref<HTMLButtonElement>} type="button" className={triggerClassName ?? "flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-left text-sm outline-ring focus-visible:outline-2"}>
        {value && <AppMark id={value} name={selected?.name || value} icon={selected?.iconUrl} size="xs" beside />}
        <span className="min-w-0 flex-1 truncate">{selected?.name || value || triggerLabel || t("appLookup.choose")}</span><ChevronsUpDown size={15} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" initialFocus={input} aria-label={t("appLookup.choose")} className="w-(--anchor-width) min-w-[min(17rem,90vw)] max-w-[calc(100vw-1rem)] p-0">
        <Command shouldFilter={false} label={t("appLookup.search")}>
          <CommandInput ref={input} aria-label={t("appLookup.search")} placeholder={t("appLookup.search")} value={text} onValueChange={setText} />
          <CommandList><CommandEmpty>{t("common.noMatches")}</CommandEmpty>
            {findAppOptions(items, text).map(app => <CommandItem key={app.appId} value={app.appId} data-checked={value === app.appId} onSelect={() => { onChange(app.appId); change(false); }}>
              <AppMark id={app.appId} name={app.name} icon={app.iconUrl} size="xs" beside />
              <span className="min-w-0 flex-1"><span className="block truncate">{app.name}</span>{app.name !== app.appId && <small className="block truncate font-mono text-muted-foreground">{app.appId}</small>}</span>
            </CommandItem>)}
          </CommandList>
        </Command>
        {!!actions?.length && <div className="grid gap-1 border-t p-1">{actions.map(action => <Button key={action.label} variant="quiet" size="sm" type="button" className="justify-start" onClick={() => { change(false); action.run(); }}>{action.label}</Button>)}</div>}
      </PopoverContent>
    </Popover>
    {allowClear && value && <Button type="button" size="icon-sm" variant="quiet" disabled={props.disabled} aria-label={t("common.clear")} onClick={() => onChange("")}><X /></Button>}
  </div>;
}

// Service selectors are restricted to IDs the service returned for this operator.
export function ServiceAppLookup({ ids, ...field }: Field & { ids: readonly string[] }) {
  const directory = useHost()?.appDirectory;
  return <AppLookup {...field} items={serviceAppOptions(ids, directory?.apps)} />;
}
