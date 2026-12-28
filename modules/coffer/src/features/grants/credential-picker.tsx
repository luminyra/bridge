import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@luminyra/console/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@luminyra/console/ui/popover";
import { Button } from "@luminyra/console/ui/button";
import { ChevronDown, KeyRound } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Credential } from "@/lib/api";

// Disabled credentials are never eligible. A page with no eligible matches can
// still have a continuation, so the next-page action lives outside the list.
export function CredentialPicker({ id, value, invalid, description, active, pending, error, more, load, onChange }: {
  id: string; value: string; invalid: boolean; description?: string; active: Credential[];
  pending: boolean; error: Error | null; more: boolean; load: () => void; onChange: (item: Credential) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = active.filter((c) => [c.name, c.id].some((v) => v.toLowerCase().includes(term)));
  const selected = active.find((c) => c.id === value);
  const change = (next: boolean) => { setOpen(next); if (!next) setQuery(""); };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger id={id} aria-invalid={invalid} aria-describedby={description} className="control flex h-10 w-full items-center justify-between gap-2 px-3 text-start text-sm">
        <KeyRound className="size-4 shrink-0" /><span className="flex-1 truncate">{selected?.name ?? t("grants.pickCredential")}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" initialFocus={input} aria-label={t("invocations.credential")} className="w-(--anchor-width) max-w-[calc(100vw-2rem)] gap-0 p-0">
        <Command shouldFilter={false} label={t("grants.searchChoices")}>
          <CommandInput ref={input} value={query} onValueChange={setQuery} placeholder={t("grants.searchChoices")} aria-label={t("grants.searchChoices")} />
          <CommandList>
            <CommandEmpty>{pending ? t("common.loading") : error ? error.message : t(more ? "grants.noLoadedMatch" : "common.noMatches")}</CommandEmpty>
            <CommandGroup>{matches.map((c) => (
              <CommandItem key={c.id} value={c.id} data-checked={c.id === value} onSelect={() => { onChange(c); change(false); }}>
                <KeyRound /><span className="truncate">{c.name}</span><small className="ms-auto text-muted-foreground">{c.provider}</small>
              </CommandItem>
            ))}</CommandGroup>
          </CommandList>
        </Command>
        {(more || error) && <div className="border-t p-1"><Button size="sm" variant="quiet" disabled={pending} className="w-full" onClick={load}>{t(pending ? "common.loading" : error ? "grants.retryChoices" : "grants.loadChoices")}</Button></div>}
      </PopoverContent>
    </Popover>
  );
}
