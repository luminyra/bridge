import { ListFilter } from "lucide-react";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { DateTimePicker } from "@luminyra/console/date-picker";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Beacon, Scope, Source, Summary, Status } from "./api";

export const Workspace = createContext<{
  api: Beacon;
  scope: Scope;
  summary: Summary;
  destinations: string[];
  events: string[];
  attribution: "first" | "last";
}>(null!);
export const useWorkspace = () => useContext(Workspace);
export function useText() {
  const zh = useTranslation().i18n.language.startsWith("zh");
  return (cn: string, en: string) => (zh ? cn : en);
}
export function useCatalogError(error: Error | null) {
  const t = useText();
  return (error as { status?: number } | null)?.status === 404
    ? new Error(
        t(
          "找不到 Beacon 分页接口，请确认服务地址，并将 Beacon 后端更新到支持分页的版本。",
          "Beacon’s catalog API could not be found. Check the service address and update Beacon to a version with pagination.",
        ),
      )
    : error;
}
export function useLabels() {
  const t = useText();
  return {
    campaigns: t("推广活动", "Campaigns"),
    channels: t("渠道", "Channels"),
    placements: t("点位", "Placements"),
    links: t("短链接", "Short links"),
    active: t("启用", "Active"),
    paused: t("暂停", "Paused"),
    revoked: t("永久撤销", "Revoked"),
  };
}
export function StatusLabel({ status, start, end }: { status: Status; start?: string; end?: string }) {
  const labels = useLabels(),
    t = useText();
  const now = Date.now();
  const label =
    status !== "active"
      ? labels[status]
      : end && Date.parse(end) <= now
        ? t("已到期", "Expired")
        : start && Date.parse(start) > now
          ? t("未开始", "Scheduled")
          : labels.active;
  return <span className="inline-flex rounded-md bg-muted px-2 py-1 text-xs font-medium">{label}</span>;
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 font-medium">
      {label}
      {children}
    </label>
  );
}
export function MomentField({ label, name, initial, required = false }: { label: string; name: string; initial: string; required?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="grid min-w-0 gap-1.5">
      <span className="font-medium">{label}</span>
      <DateTimePicker name={name} aria-label={label} value={value} onChange={setValue} required={required} seconds clearable={!required} />
    </div>
  );
}
export function Choice({
  label,
  items,
  value,
  onChange,
  name,
  required,
  disabled,
}: {
  label: string;
  items: Source[];
  value?: string;
  onChange?: (value: string) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const t = useText();
  return (
    <Field label={label}>
      <SelectDropdown icon={<ListFilter />}
        name={name}
        required={required}
        disabled={disabled}
        aria-label={label}
        {...(onChange ? { value: value ?? "", onChange } : { defaultValue: value ?? "" })}
        items={[{ value: "", label: required ? t("请选择", "Select…") : t("全部", "All") }, ...items.map((item) => ({ value: item.id, label: item.name }))]}
      />
    </Field>
  );
}
