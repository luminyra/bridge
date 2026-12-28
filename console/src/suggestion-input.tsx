import { Autocomplete as Primitive } from "@base-ui/react/autocomplete";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { type ComponentProps, useState } from "react";

import { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem, AutocompleteList } from "./ui/autocomplete";

// Each suggestion is optional. Keep arbitrary text, including values that
// have never appeared in the service's catalog.
export function SuggestionInput({ items, icon, openOnInputClick, value, onChange, name, required, disabled, ...input }: Omit<ComponentProps<typeof AutocompleteInput>, "onChange" | "value"> & {
  items: string[];
  openOnInputClick?: boolean;
  icon?: (item: string) => React.ReactNode;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { contains } = Primitive.useFilter();
  const matches = openOnInputClick && items.includes(value) ? items : items.filter((item) => contains(item, value.trim()));
  const hasChoice = matches.some((item) => item !== value);
  return (
    <Autocomplete openOnInputClick={openOnInputClick} items={items} filteredItems={matches} open={open && hasChoice} onOpenChange={setOpen} value={value} name={name} required={required} disabled={disabled} onValueChange={onChange}>
      {icon || openOnInputClick ? (
        <div className="relative">
          {icon && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">{icon(value)}</span>}
          {openOnInputClick && hasChoice && <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-3 right-3 size-4 text-muted-foreground" />}
          <AutocompleteInput {...input} className={cn(icon && "pl-10", openOnInputClick && "pr-10", input.className)} />
        </div>
      ) : <AutocompleteInput {...input} />}
      <AutocompleteContent>
        <AutocompleteList>{(item: string) => <AutocompleteItem key={item} value={item}>{icon?.(item)}{item}</AutocompleteItem>}</AutocompleteList>
      </AutocompleteContent>
    </Autocomplete>
  );
}
