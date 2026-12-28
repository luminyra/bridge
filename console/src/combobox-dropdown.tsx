import { InputGroupAddon } from "./ui/input-group";
import { useTranslation } from "react-i18next";

import type { Option } from "./select-dropdown";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "./ui/combobox";
import { cn } from "cn";

// ComboboxDropdown picks one of many options, filtered as you type:
// members, providers, routes. An empty value is no choice.
export function ComboboxDropdown({
  id,
  items,
  value,
  onChange,
  placeholder,
  icon,
  disabled,
  className,
  "aria-label": label,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: {
  id?: string;
  items: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  icon?: Option["icon"];
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const { t } = useTranslation();
  const selected = items.find((o) => o.value === value) ?? null;
  const mark = selected?.icon ?? icon;
  return (
    <Combobox items={items} value={selected} onValueChange={(o: Option | null) => onChange(o?.value ?? "")} disabled={disabled} autoHighlight>
      <ComboboxInput id={id} aria-label={label} aria-invalid={invalid} aria-describedby={describedBy} placeholder={placeholder} showClear={!!selected} className={cn("w-full", className)}>
        {mark && <InputGroupAddon aria-hidden="true">{mark}</InputGroupAddon>}
      </ComboboxInput>
      <ComboboxContent>
        <ComboboxEmpty>{t("common.noMatches")}</ComboboxEmpty>
        <ComboboxList>
          {(o: Option) => (
            <ComboboxItem key={o.value} value={o}>
              {o.icon ?? icon}
              <span className="truncate">{o.label}</span>
              {o.detail && <span className="ml-auto shrink-0 pr-5 text-xs text-muted-foreground">{o.detail}</span>}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
