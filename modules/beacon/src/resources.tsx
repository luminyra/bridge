import { ErrorAlert } from "@luminyra/console/error-alert";
import { Button } from "@luminyra/console/ui/button";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "@luminyra/console/ui/combobox";
import { InputGroupAddon } from "@luminyra/console/ui/input-group";
import { MapPin, Megaphone, QrCode, Share2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { sourceName, type Criteria, type Kind, type Related, type Source, type State } from "./api";
import { useCatalogError, useText, useWorkspace } from "./shared";

export function useSearchTerm(value: string) {
  const [term, setTerm] = useState(value.trim());
  useEffect(() => {
    const timer = setTimeout(() => setTerm(value.trim()), 200);
    return () => clearTimeout(timer);
  }, [value]);
  return term;
}
function usePage(kind: Kind, criteria: Criteria, cursor: string, enabled: boolean, limit = 20) {
  const { api, scope } = useWorkspace();
  return useQuery(
    {
      queryKey: ["beacon", scope, "catalog", kind, criteria, cursor, limit],
      queryFn: ({ signal }) => api.catalog(scope, kind, criteria, cursor, limit, signal),
      enabled,
    },
    api.client,
  );
}
export function useCursor(signature: string) {
  const [position, setPosition] = useState({ signature, cursors: [""] });
  if (position.signature !== signature) setPosition({ signature, cursors: [""] });
  const cursors = position.signature === signature ? position.cursors : [""];
  return {
    cursor: cursors.at(-1)!,
    page: (next?: string) => ({
      number: cursors.length,
      hasNext: !!next && !cursors.includes(next),
      next: () => {
        if (next && !cursors.includes(next)) setPosition({ signature, cursors: [...cursors, next] });
      },
      prev: () => {
        if (cursors.length > 1) setPosition({ signature, cursors: cursors.slice(0, -1) });
      },
    }),
  };
}
export function useCatalog(kind: Kind, criteria: Criteria, enabled = true) {
  const { cursor, page } = useCursor(JSON.stringify([kind, criteria]));
  const query = usePage(kind, criteria, cursor, enabled);
  return { query, error: useCatalogError(query.error), ...page(query.data?.next_cursor) };
}
export function Pager({ page }: { page: ReturnType<ReturnType<typeof useCursor>["page"]> }) {
  const t = useText();
  if (page.number === 1 && !page.hasNext) return null;
  return (
    <div className="flex items-center justify-end gap-2 border-t px-3 py-2">
      <span className="mr-auto text-xs tabular-nums text-muted-foreground" aria-live="polite">
        {t("第 " + page.number + " 页", "Page " + page.number)}
      </span>
      <Button type="button" size="sm" variant="outline" disabled={page.number <= 1} onClick={page.prev}>
        {t("上一页", "Previous")}
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={!page.hasNext} onClick={page.next}>
        {t("下一页", "Next")}
      </Button>
    </div>
  );
}
function option(item: State[Kind][number], related: Related): Source {
  const name = "channel" in item ? sourceName(related.channels, item.channel) + " · " + item.name : "code" in item ? item.name + " · " + item.code : item.name;
  return { id: item.id, name };
}
export function ResourceName({ kind, id }: { kind: Kind; id: string }) {
  const { data } = usePage(kind, { id }, "", !!id, 1);
  return data?.items[0]?.name ?? id;
}
export function ResourceChoice({
  kind,
  label,
  value,
  onChange,
  criteria = {},
  name,
  required,
  disabled,
}: {
  kind: Kind;
  label: string;
  value?: string;
  onChange?: (id: string) => void;
  criteria?: Criteria;
  name?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const t = useText(),
    fieldId = useId();
  const [open, setOpen] = useState(false),
    [typed, setTyped] = useState("");
  const Icon = { campaigns: Megaphone, channels: Share2, placements: MapPin, links: QrCode }[kind];
  const [chosen, setChosen] = useState<Source | null>(null);
  const id = value ?? chosen?.id ?? "";
  const current = usePage(kind, { id }, "", !!id && id !== chosen?.id, 1);
  const page = useCatalog(kind, { ...criteria, q: useSearchTerm(typed) }, open && !disabled);
  const data = page.query.data;
  const items = data ? data.items.map((item) => option(item, data.related)) : [];
  const selected = chosen?.id === id ? chosen : current.data?.items[0] ? option(current.data.items[0], current.data.related) : id ? { id, name: id } : null;
  return (
    <div className="grid min-w-0 gap-1.5">
      <label className="font-medium" htmlFor={fieldId}>
        {label}
      </label>
      <Combobox
        items={items}
        value={selected}
        open={open}
        name={name}
        required={required}
        disabled={disabled}
        filter={null}
        itemToStringLabel={(o: Source) => o.name}
        itemToStringValue={(o: Source) => o.id}
        isItemEqualToValue={(a: Source, b: Source) => a.id === b.id}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setTyped("");
        }}
        onInputValueChange={(text, details) => {
          if (details.reason === "input-change" || details.reason === "clear-press") setTyped(text);
        }}
        onValueChange={(item: Source | null) => {
          setChosen(item);
          onChange?.(item?.id ?? "");
        }}
      >
        <ComboboxInput
          id={fieldId}
          aria-label={label}
          placeholder={required ? t("请选择", "Select…") : t("全部", "All")}
          disabled={disabled}
          showClear={!!selected && !disabled}
        >
          <InputGroupAddon aria-hidden="true"><Icon /></InputGroupAddon>
        </ComboboxInput>
        <ComboboxContent>
          <ComboboxList>
            {(item: Source) => (
              <ComboboxItem key={item.id} value={item}>
                <Icon />
                {item.name}
              </ComboboxItem>
            )}
          </ComboboxList>
          {page.error ? (
            <ErrorAlert error={page.error} />
          ) : (
            !items.length && (
              <p className="p-2 text-sm text-muted-foreground" role="status">
                {page.query.isLoading ? t("正在加载…", "Loading…") : t("无匹配结果", "No matches")}
              </p>
            )
          )}
          <Pager page={page} />
        </ComboboxContent>
      </Combobox>
    </div>
  );
}
