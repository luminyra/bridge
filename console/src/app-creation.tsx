import { ImagePlus, UserRound, Users } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { accountGroups } from "./lib/account-groups";
export { accountSource } from "./lib/account-groups";

import { AppMark } from "./app-mark";
import { iconTypes, type IconProblem, readIcon } from "./lib/icon-file";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";

type App = { appId: string; poolId: string; name: string; iconUrl: string };

export function AccountChoice({ apps, visibleApps, value, onChange }: { apps: App[]; visibleApps?: App[]; value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [all, setAll] = useState(false);
  const groups = accountGroups(apps, visibleApps);
  const hasOther = groups.some((pool) => !pool.visible);
  const options = groups.filter((pool) => all || pool.visible || pool.value === value)
    .map((pool) => ({ ...pool, label: pool.members.map((a) => a.name || a.appId).join(t("appCreation.separator")) }));
  const selected = options.find((o) => o.value === value);
  const mark = (app: App) => <AppMark id={app.appId} name={app.name} icon={app.iconUrl} size="xs" beside />;
  return <fieldset className="min-w-0 space-y-2">
    <legend className="mb-1 text-sm font-medium">{t("appCreation.accounts")}</legend>
    <RadioGroup
      aria-label={t("appCreation.accounts")}
      name={id}
      value={value ? "shared" : "own"}
      onValueChange={(next) => onChange(next === "shared" ? "choose" : "")}
      className="flex flex-wrap gap-x-5 gap-y-2 text-sm"
    >
      <label className="inline-flex items-center gap-2"><RadioGroupItem value="own" aria-label={t("appCreation.own")} /><UserRound className="size-4" />{t("appCreation.own")}</label>
      {groups.length > 0 && <label className="inline-flex items-center gap-2"><RadioGroupItem value="shared" aria-label={t("appCreation.shared")} /><Users className="size-4" />{t("appCreation.shared")}</label>}
    </RadioGroup>
    {value ? <>
      {hasOther && <label className="flex w-fit items-center gap-2 text-sm text-muted-foreground">
        <Checkbox checked={all} onCheckedChange={(checked) => setAll(checked === true)} />{t("appCreation.allGroups")}
      </label>}
      {options.length === 0 ? <p className="text-sm text-muted-foreground">{t("appCreation.noGroups")}</p> : <Select items={options} value={selected?.value ?? null} onValueChange={(v) => onChange(v ?? "choose")}>
        <SelectTrigger className="w-full" aria-label={t("appCreation.choose")} aria-describedby={id + "-impact"}>
          <SelectValue placeholder={t("appCreation.choose")}>{selected && <>{mark(selected.members[0])}<span className="truncate">{selected.label}</span></>}</SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>{options.map((o) => <SelectItem key={o.value} value={o.value}>
          {mark(o.members[0])}<span className="whitespace-normal break-words">{o.label}</span><small className="ms-auto whitespace-nowrap text-muted-foreground">{t("appCreation.members", { count: o.members.length })}</small>
        </SelectItem>)}</SelectContent>
      </Select>}
      <p id={id + "-impact"} className="text-sm text-muted-foreground">{t("appCreation.impact")}</p>
    </> : <p className="text-sm text-muted-foreground">{t("appCreation.independentHint")}</p>}
  </fieldset>;
}

export function CreateIcon({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const version = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<IconProblem>();
  useEffect(() => () => { version.current++; }, []);
  const choose = async (file?: File) => {
    if (!file) return;
    const request = ++version.current;
    onChange("reading"); setProblem(undefined);
    const result = await readIcon(file);
    if (version.current !== request) return;
    if ("url" in result) onChange(result.url);
    else { onChange("invalid"); setProblem(result.problem); }
  };
  return <div className="space-y-2">
    <label className="text-sm font-medium" htmlFor={id}>{t("appCreation.icon")}</label>
    <div className="flex items-center gap-3">
      <AppMark id={name || id} name={name || "·"} icon={value.startsWith("data:") ? value : undefined} beside />
      <input ref={input} type="file" id={id} accept={iconTypes.join(",")} className="sr-only" tabIndex={-1} aria-describedby={id + "-hint"} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
      <Button type="button" size="sm" variant="outline" onClick={() => input.current?.click()}><ImagePlus />{t("appCreation.pickIcon")}</Button>
      {value && <Button type="button" size="sm" variant="ghost" onClick={() => { version.current++; onChange(""); setProblem(undefined); }}>{t("appCreation.clearIcon")}</Button>}
    </div>
    <p className="text-xs text-muted-foreground" id={id + "-hint"}>{t("appCreation.iconHint")}</p>
    {problem && <p role="alert" className="text-sm text-destructive">{t(`appCreation.problem.${problem}`)}</p>}
  </div>;
}
