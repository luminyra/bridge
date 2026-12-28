import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { cn } from "cn";

export interface Option {
  value: string;
  label: string;
  // detail is a second, quieter word, such as what kind of thing it is.
  detail?: string;
  disabled?: boolean;
  // icon stands before the label, such as a vendor's mark.
  icon?: React.ReactNode;
}

// SelectDropdown picks one of a few options with shadcn's Select.
export function SelectDropdown({
  id,
  items,
  icon,
  name,
  defaultValue,
  required,
  value,
  onChange,
  placeholder,
  disabled,
  size,
  className,
  "aria-label": label,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: {
  id?: string;
  items: Option[];
  icon?: Option["icon"];
  name?: string;
  defaultValue?: string;
  required?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  return (
    <Select items={items} name={name} required={required} defaultValue={defaultValue} value={value} onValueChange={(v) => onChange?.(String(v ?? ""))} disabled={disabled}>
      <SelectTrigger id={id} size={size} aria-label={label} aria-invalid={invalid} aria-describedby={describedBy} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder}>
          {icon || items.some((item) => item.icon) ? (selected) => {
            const item = items.find((option) => option.value === selected);
            return <>{item?.icon ?? icon}<span className="truncate">{item?.label ?? (selected || placeholder)}</span></>;
          } : undefined}
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
            {o.icon ?? icon}
            {o.label}
            {o.detail && <span className="ml-auto pl-3 text-xs text-muted-foreground">{o.detail}</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
