import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { SuggestionInput } from "@luminyra/console/suggestion-input";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftToLine, ArrowRightToLine, Layers, Megaphone, Plus, Share2, X } from "lucide-react";
import { useState } from "react";
import { localTime, timestamp, type Funnel } from "./api";
import { FiltersPanel, emptyFilters } from "./catalog";
import { Field, MomentField, useWorkspace, useText } from "./shared";

import { ResourceName } from "./resources";

const day = 86400000;
function lastWeek(events: string[]): Funnel {
  const end = Math.trunc(Date.now() / 1000) * 1000;
  return {
    steps: ["redirect", ...(events.includes("landing") ? ["landing"] : []), "ward.user.created"],
    startTime: new Date(end - 7 * day).toISOString(),
    endTime: new Date(end).toISOString(),
  };
}
export function Analysis() {
  const { api, scope, attribution, events } = useWorkspace(),
    t = useText();
  const [query, setQuery] = useState<Funnel>(() => ({ ...lastWeek(events), attribution }));
  const [steps, setSteps] = useState(query.steps);
  const [filters, setFilters] = useState(emptyFilters);
  const [invalid, setInvalid] = useState("");
  const report = useQuery(
    {
      queryKey: ["funnel", scope, query],
      queryFn: ({ signal }) => api.funnel(scope, query, signal),
    },
    api.client,
  );
  const results = report.data?.steps ?? [];
  const first = results[0]?.reached ?? 0;
  const last = results.at(-1);
  const drop = results.slice(1).reduce<{ from: string; to: string; lost: number } | undefined>((biggest, step, i) => {
    const lost = results[i].reached - step.reached;
    return lost > (biggest?.lost ?? 0) ? { from: results[i].name, to: step.name, lost } : biggest;
  }, undefined);
  return (
    <>
      <Section
        title={t("筛选范围", "Scope")}
        description={t(
          "使用本地时间，最长 93 天。按顺序填写事件名，也可单独查询一个事件。",
          "Use local time, up to 93 days. Enter event names in order, or query a single event.",
        )}
      >
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const startTime = timestamp(String(form.get("start"))),
              endTime = timestamp(String(form.get("end")));
            const range = Date.parse(endTime) - Date.parse(startTime);
            const ordered = steps.map((item) => item.trim());
            if (range <= 0 || range > 93 * day) return setInvalid(t("请选择 93 天内的有效范围", "Choose a valid interval of up to 93 days"));
            if (ordered.includes("")) return setInvalid(t("请填写事件名", "Enter an event name"));
            setInvalid("");
            const next: Funnel = {
              ...filters,
              startTime,
              endTime,
              steps: ordered,
              referral: String(form.get("referral") ?? ""),
              attribution: form.get("attribution") === "first" ? "first" : "last",
            };
            setQuery(next);
            if (JSON.stringify(next) === JSON.stringify(query)) void report.refetch();
          }}
        >
          <FiltersPanel value={filters} setValue={setFilters} withLink />
          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            <MomentField label={t("开始时间", "From")} name="start" initial={localTime(query.startTime)} required />
            <MomentField label={t("结束时间", "Until")} name="end" initial={localTime(query.endTime)} required />
          </div>
          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            <Field label={t("投放方式", "Distribution")}>
              <SelectDropdown
                name="referral"
                defaultValue=""
                aria-label={t("投放方式", "Distribution")}
                items={[
                  { value: "", icon: <Layers />, label: t("全部", "All") },
                  { value: "true", icon: <Share2 />, label: t("用户分享", "Personal referrals") },
                  { value: "false", icon: <Megaphone />, label: t("直接投放", "Direct placement") },
                ]}
              />
            </Field>
            <Field label={t("Ward 注册归因", "Ward registration attribution")}>
              <SelectDropdown
                name="attribution"
                defaultValue={attribution}
                aria-label={t("Ward 注册归因", "Ward registration attribution")}
                items={[
                  { value: "first", icon: <ArrowLeftToLine />, label: t("首次触达", "First touch") },
                  { value: "last", icon: <ArrowRightToLine />, label: t("末次触达", "Last touch") },
                ]}
              />
            </Field>
          </div>
          <p className="text-muted-foreground">
            {attribution === "first"
              ? t("其他业务转化按应用配置的首次触达记录。", "Other conversions follow the app’s first-touch policy.")
              : t("其他业务转化按应用配置的末次触达记录。", "Other conversions follow the app’s last-touch policy.")}
          </p>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {steps.map((name, i) => (
              <div key={i} className="flex min-w-0 items-center gap-1">
                <span className="w-5 text-center font-semibold tabular-nums">{i + 1}</span>
                <SuggestionInput
                  aria-label={t("事件", "Event") + " " + (i + 1)}
                  items={events}
                  value={name}
                  required
                  onChange={(next) => setSteps(steps.with(i, next))}
                />
                <Button
                  type="button"
                  variant="quiet"
                  size="icon-sm"
                  disabled={steps.length === 1}
                  aria-label={t("移除事件", "Remove event") + " " + (i + 1)}
                  onClick={() => setSteps(steps.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>
          <ErrorAlert error={invalid} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" disabled={steps.length >= 12} onClick={() => setSteps([...steps, ""])}>
              <Plus />
              {t("添加步骤", "Add step")}
            </Button>
            <Button type="submit" disabled={report.isFetching}>
              {t("查询", "Run report")}
            </Button>
          </div>
        </form>
      </Section>
      <Section
        title={t("转化漏斗", "Conversion funnel")}
        description={t(
          "跳转包含预览或爬虫请求。绑定身份前按触点去重，绑定后按用户去重，人数仅供估算。转化率以首步顺序到达量为基数。",
          "Redirects can include bots and previews. Counts use distinct touches before identification and users afterwards. Conversion uses the first step as the denominator.",
        )}
      >
        <ErrorAlert error={report.error} />
        {report.isFetching && <p role="status">{t("正在查询…", "Loading…")}</p>}
        {!report.error && report.data && (
          <>
            <p className="text-xs text-muted-foreground">
              {new Date(query.startTime).toLocaleString()} – {new Date(query.endTime).toLocaleString()} ·{" "}
              {(["campaign", "channel", "placement", "link"] as const)
                .filter((field) => query[field])
                .map((field, index) => (
                  <span key={field}>
                    {index > 0 && " / "}
                    <ResourceName kind={`${field}s`} id={query[field]!} />
                  </span>
                ))}
              {!query.campaign && !query.channel && !query.placement && !query.link && t("全部来源", "All sources")}{" "}
              {query.referral && " · " + (query.referral === "true" ? t("用户分享", "Personal referrals") : t("直接投放", "Direct placement"))} ·{" "}
              {query.attribution === "first" ? t("首次触达", "First touch") : t("末次触达", "Last touch")}
            </p>
            {results.length > 1 && first > 0 && last && <div className="grid min-w-0 gap-4 rounded-lg border bg-muted/25 p-4 sm:grid-cols-2">
              <div><h3 className="text-xs text-muted-foreground">{t("首步至末步转化率", "First-to-last conversion")}</h3>
                <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{(100 * last.reached / first).toFixed(1)}%</p>
                <p className="mt-1 text-xs text-muted-foreground">{last.reached.toLocaleString()} / {first.toLocaleString()}</p>
              </div>
              <div><h3 className="text-xs text-muted-foreground">{t("流失人数最多的环节", "Largest drop in people")}</h3>
                <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{drop?.lost.toLocaleString() ?? "0"}</p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{drop ? drop.from + " → " + drop.to : t("各步到达人数相同", "Every step retained the same count")}</p>
              </div>
            </div>}
            {!results.length && <p className="text-sm text-muted-foreground">{t("所选范围没有漏斗步骤。", "No funnel steps in this range.")}</p>}
            <ol className="@container/results divide-y">
              {results.map(({ name, count, unique, reached }, index) => {
                const percent = first ? (reached * 100) / first : 0;
                return (
                  <li className="grid min-w-0 gap-4 py-3 @2xl/results:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" key={index}>
                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-baseline gap-2"><span className="font-mono text-xs text-muted-foreground" aria-hidden>{String(index + 1).padStart(2, "0")}</span><h3 className="break-all font-medium">{name}</h3></div>
                      <div className="h-3.5 overflow-hidden rounded-sm bg-muted" aria-hidden="true">
                        <div className="h-full rounded-sm bg-chart-1" style={{ width: percent + "%" }} />
                      </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-3 tabular-nums @lg/results:grid-cols-4">
                      {[
                        [t("总次数", "Events"), count.toLocaleString()],
                        [t("去重访客", "Distinct"), unique.toLocaleString()],
                        [t("顺序到达", "Reached in order"), reached.toLocaleString()],
                        [t("转化率", "Conversion"), first ? percent.toFixed(1) + "%" : "—"],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="break-all font-medium">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </Section>
    </>
  );
}
