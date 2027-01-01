import { ErrorAlert } from "@luminyra/console/error-alert";
import { FormField } from "@luminyra/console/form-field";
import { FormSection } from "@luminyra/console/form-section";
import { List, ListItem, Row, Section, Settings as Card } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { TagInput } from "@luminyra/console/tag-input";
import { Input } from "@luminyra/console/ui/input";
import { Textarea } from "@luminyra/console/ui/textarea";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftToLine, ArrowRightToLine } from "lucide-react";
import { useRef } from "react";
import { type FieldErrors, type FieldPath, type FieldValues, type Resolver, useForm } from "react-hook-form";

import { destinationProblem, eventProblem, type Rules, type Settings, type SettingsChange, type UsingCampaign } from "./api";
import { Pager, useCursor } from "./resources";
import { useText, useWorkspace } from "./shared";

const lines = (text: string) => [...new Set(text.split("\n").map((line) => line.trim()).filter(Boolean))];
const days = (v: { days: string }) => Number(v.days.trim());
const missing = (from: string[], to: string[]) => from.filter((item) => !to.includes(item));

// checked refuses a form for what problem says is wrong, under one field.
function checked<T extends FieldValues>(field: FieldPath<T>, problem: (values: T) => string | undefined): Resolver<T> {
  return (values) => {
    const message = problem(values);
    return message ? { values: {}, errors: { [field]: { type: "check", message } } as FieldErrors<T> } : { values, errors: {} };
  };
}

// SettingsPage is the rules of an app: where its links may lead, and what
// counts for a visit.
export function SettingsPage() {
  const t = useText();
  const { api, scope } = useWorkspace();
  const query = useQuery({ queryKey: ["beacon", scope, "settings"], queryFn: ({ signal }) => api.settings(scope, signal) }, api.client);
  const settings = query.data;
  if (!settings) {
    if (!query.error) return <p role="status">{t("正在加载…", "Loading…")}</p>;
    return (
      <ErrorAlert
        error={
          (query.error as { status?: number }).status === 404
            ? t("当前推广服务还不支持在这里修改设置，请先升级。", "This Beacon cannot change settings here yet. Update it first.")
            : query.error
        }
      />
    );
  }
  return (
    <>
      <ErrorAlert error={query.error} />
      <p className="text-muted-foreground">
        {settings.saved
          ? t("保存后立即生效，服务器配置文件中的对应规则不再使用。", "Changes take effect at once. The rules in the server’s configuration file are no longer used.")
          : t("目前使用服务器配置文件中的规则。首次保存后，以这里的设置为准。", "The rules in the server’s configuration file apply. Once you save, those set here replace them.")}
      </p>
      {settings.editable ? (
        <Card>
          <Destinations settings={settings} />
          <Attribution settings={settings} />
          <Events settings={settings} />
        </Card>
      ) : (
        <ReadOnly settings={settings} />
      )}
      <Changes />
    </>
  );
}

// useSave saves a part of the rules with the others as they were read. hold
// keeps the ones on screen when the operator asks to save: a question that stays
// open while somebody else saves must not go on with theirs unseen.
function useSave(settings: Settings) {
  const t = useText();
  const { api, scope } = useWorkspace();
  const held = useRef(settings);
  const hold = () => {
    held.current = settings;
  };
  const save = async (part: Partial<Rules>) => {
    const { destinations, attribution, window_days, events, conversions, revision } = held.current;
    try {
      await api.saveSettings(scope, { destinations, attribution, window_days, events, conversions, ...part }, revision);
    } catch (error) {
      const { status, campaigns } = error as { status?: number; campaigns?: UsingCampaign[] };
      if (campaigns?.length) {
        const names = campaigns.map((c) => c.name + " (" + c.destination + ")").join(t("、", ", "));
        throw new Error(
          t("未保存：这些活动仍在使用要删除的落地页：", "Not saved: these campaigns still use a page you removed: ") +
            names +
            t("。请先更换活动的落地页，或暂停活动。", ". Give them another page or pause them first."),
        );
      }
      if (status === 409) throw new Error(t("未保存：已有其他人修改设置。请取消后核对最新内容，再重新保存。", "Not saved: someone else changed the settings. Cancel, check the latest ones and save again."));
      if (status === 400) throw new Error(t("未保存：推广服务不接受这些内容，请检查网址和事件名。", "Not saved: Beacon refused these values. Check the URLs and event names."));
      if (status === 403) throw new Error(t("未保存：你没有修改设置的权限。", "Not saved: you may not change these settings."));
      throw error;
    }
  };
  return { hold, save };
}

function Destinations({ settings }: { settings: Settings }) {
  const t = useText(),
    { hold, save } = useSave(settings);
  const problemOf = (pages: string[]) => {
    if (!pages.length) return t("至少填写一个落地页。", "Enter at least one destination.");
    if (pages.length > 50) return t("最多 50 个落地页。", "At most 50 destinations.");
    for (const page of pages) {
      const problem = destinationProblem(page);
      if (problem)
        return (
          page.slice(0, 100) +
          {
            https: t("：需要完整的 https 网址。", ": use a whole https URL."),
            parts: t("：不能包含账号、问号参数、# 片段、反斜杠或空格。", ": remove credentials, query, fragment, backslashes and spaces."),
            long: t("：网址过长。", ": this URL is too long."),
          }[problem]
        );
    }
  };
  const form = useForm({
    resolver: checked<{ destinations: string }>("destinations", (v) => problemOf(lines(v.destinations))),
    values: { destinations: settings.destinations.join("\n") },
  });
  return (
    <FormSection
      form={form}
      title={t("允许的落地页", "Allowed destinations")}
      description={t("短链接只能跳转到这些页面。不要添加会继续跳转到其他网站，或打开后就能获得访问权限的页面。", "Short links lead only to these pages. Do not add a page that redirects elsewhere or grants access to whoever opens it.")}
      ask={(v) => {
        hold();
        const gone = missing(settings.destinations, lines(v.destinations));
        return gone.length
          ? {
              description:
                t("将删除：", "You are removing: ") +
                gone.join(t("、", ", ")) +
                t("。已暂停的活动再次启用前，需要更换为允许的落地页。", ". Paused campaigns that use them need an allowed page to run again."),
              confirmLabel: t("保存", "Save"),
            }
          : undefined;
      }}
      onSubmit={(v) => save({ destinations: lines(v.destinations) })}
    >
      <FormField control={form.control} name="destinations" label={t("落地页", "Destinations")} description={t("每行一个。启用中的活动正在使用的页面不能删除。", "One per line. Pages that active campaigns use cannot be removed.")}>
        {(field) => <Textarea {...field} spellCheck={false} className="min-h-24 font-mono" placeholder="https://www.example.com/start" />}
      </FormField>
    </FormSection>
  );
}

function Attribution({ settings }: { settings: Settings }) {
  const t = useText(),
    { hold, save } = useSave(settings);
  const form = useForm({
    resolver: checked<{ attribution: string; days: string }>("days", (v) =>
      /^\d{1,3}$/.test(v.days.trim()) && days(v) >= 1 && days(v) <= 90 ? undefined : t("请填写 1 到 90 的整数。", "Enter a whole number from 1 to 90."),
    ),
    values: { attribution: settings.attribution, days: String(settings.window_days) },
  });
  return (
    <FormSection
      form={form}
      title={t("归因", "Attribution")}
      description={t("用户多次访问后完成转化时，算给哪一次访问，以及访问多久内有效。", "Which visit gets the credit when somebody visited more than once, and for how long a visit counts.")}
      ask={(v) => {
        hold();
        const next = days(v);
        if (next === settings.window_days) return undefined;
        return {
          description:
            next > settings.window_days
              ? t("调长后，已经清理的访问不会恢复。归因期超过 30 天时，访问记录也会保留更久，请确认隐私政策允许。", "Visits that were already deleted do not come back. Past 30 days, visits are also kept longer: check that your privacy policy allows it.")
              : t("调短后，超过新归因期的访问不再计入新的转化，超过 30 天的访问记录会在一小时内清理，无法恢复。", "Visits past the new window no longer get credit, and those older than 30 days are deleted within the hour for good."),
          confirmLabel: t("保存", "Save"),
        };
      }}
      onSubmit={(v) => save({ attribution: v.attribution === "first" ? "first" : "last", window_days: days(v) })}
    >
      <FormField control={form.control} name="attribution" label={t("归因方式", "Credit")}>
        {(field) => (
          <SelectDropdown
            id={field.id}
            value={field.value}
            onChange={field.onChange}
            items={[
              { value: "first", icon: <ArrowLeftToLine />, label: t("首次触达", "First touch") },
              { value: "last", icon: <ArrowRightToLine />, label: t("末次触达", "Last touch") },
            ]}
          />
        )}
      </FormField>
      <FormField
        control={form.control}
        name="days"
        label={t("归因期（天）", "Attribution window (days)")}
        description={t("1 到 90 天。适用于应用事件、登录和后端回传的转化。报表中的注册固定按 30 天计算。", "From 1 to 90. Applies to app events, sign-ins and the conversions your backend reports. Registrations in reports always count for 30 days.")}
      >
        {(field) => <Input {...field} inputMode="numeric" />}
      </FormField>
    </FormSection>
  );
}

function Events({ settings }: { settings: Settings }) {
  const t = useText(),
    { hold, save } = useSave(settings);
  const problemOf = ({ events, conversions }: Pick<Rules, "events" | "conversions">) => {
    const problem = eventProblem(events, conversions);
    switch (problem?.kind) {
      case "many":
        return t("每类最多 50 个。", "At most 50 of each kind.");
      case "reserved":
        return problem.name + t(" 由推广服务自动记录，不能添加。", " is recorded by Beacon itself and cannot be added.");
      case "both":
        return problem.name + t(" 不能同时是应用事件和转化事件。", " cannot be both an app event and a conversion.");
      case "name":
        return problem.name.slice(0, 100) + t("：请以小写字母开头，只用小写字母、数字、_ 和 -，最长 64 个字符。", ": start with a lower case letter, and use only lower case letters, digits, _ and -, up to 64 characters.");
    }
  };
  const form = useForm({
    resolver: checked<Pick<Rules, "events" | "conversions">>("conversions", problemOf),
    values: { events: settings.events, conversions: settings.conversions },
  });
  return (
    <FormSection
      form={form}
      title={t("事件", "Events")}
      description={t("列表以外的事件会被拒绝。访问、登录和注册会自动记录，不用添加。", "Other events are refused. Visits, sign-ins and registrations are recorded without being listed.")}
      ask={(v) => {
        hold();
        const gone = [...missing(settings.events, v.events), ...missing(settings.conversions, v.conversions)];
        return gone.length
          ? {
              description:
                t("将移除：", "You are removing: ") +
                gone.join(t("、", ", ")) +
                t("。之后再上报会被拒绝，已统计的数据保留。请确认应用和后端已不再发送。", ". Reports of them are refused from now on, and what was counted stays. Make sure your apps and backend no longer send them."),
              confirmLabel: t("保存", "Save"),
            }
          : undefined;
      }}
      onSubmit={(v) => save({ events: v.events, conversions: v.conversions })}
    >
      <FormField control={form.control} name="events" label={t("应用事件", "App events")} description={t("由网页或应用上报，任何人都可能伪造，不要用来结算或发放奖励。", "Reported by pages and apps. Anyone could forge them, so do not pay or reward anything by them.")}>
        {({ id, value, onChange, "aria-invalid": invalid, "aria-describedby": described }) => <TagInput id={id} value={value} onChange={onChange} aria-invalid={invalid} aria-describedby={described} mono placeholder="landing" />}
      </FormField>
      <FormField control={form.control} name="conversions" label={t("转化事件", "Conversions")} description={t("只接受业务后端用密钥回传。", "Taken only from your backend, with its key.")}>
        {({ id, value, onChange, "aria-invalid": invalid, "aria-describedby": described }) => <TagInput id={id} value={value} onChange={onChange} aria-invalid={invalid} aria-describedby={described} mono placeholder="paid" />}
      </FormField>
    </FormSection>
  );
}

function ReadOnly({ settings }: { settings: Settings }) {
  const t = useText(),
    names = useNames();
  const text = (rules: string[]) => (rules.length ? rules.map((item) => <p key={item} className="break-all font-mono">{item}</p>) : <p>{names.none}</p>);
  return (
    <>
      <p role="status" className="text-muted-foreground">
        {t("你可以查看设置。需要修改时，请让管理员授予推广设置权限（默认角色 beacon_settings）。", "You can view these settings. To change them, ask an administrator for the settings role (beacon_settings by default).")}
      </p>
      <Card>
        <Row title={names.destinations}>{text(settings.destinations)}</Row>
        <Row title={names.attribution}>{names.credit(settings.attribution)}</Row>
        <Row title={names.window_days}>{names.days(settings.window_days)}</Row>
        <Row title={names.events}>{text(settings.events)}</Row>
        <Row title={names.conversions}>{text(settings.conversions)}</Row>
      </Card>
    </>
  );
}

function useNames() {
  const t = useText();
  return {
    destinations: t("允许的落地页", "Allowed destinations"),
    attribution: t("归因方式", "Credit"),
    window_days: t("归因期", "Attribution window"),
    events: t("应用事件", "App events"),
    conversions: t("转化事件", "Conversions"),
    none: t("无", "None"),
    credit: (value: Rules["attribution"]) => (value === "first" ? t("首次触达", "First touch") : t("末次触达", "Last touch")),
    days: (n: number) => t(n + " 天", n === 1 ? "1 day" : n + " days"),
  };
}

// Changes is who saved the settings, and what was different after each save.
function Changes() {
  const t = useText(),
    names = useNames();
  const { api, scope } = useWorkspace();
  const { cursor, page } = useCursor("settings");
  const query = useQuery({ queryKey: ["beacon", scope, "settings", "changes", cursor], queryFn: ({ signal }) => api.settingsChanges(scope, cursor, signal) }, api.client);
  const told = ({ before, after }: SettingsChange) => [
    ...(["destinations", "events", "conversions"] as const).flatMap((key) => {
      const parts = [...missing(after[key], before[key]).map((item) => "+ " + item), ...missing(before[key], after[key]).map((item) => "− " + item)];
      return parts.length ? [names[key] + t("：", ": ") + parts.join(t("，", ", "))] : [];
    }),
    ...(before.attribution !== after.attribution ? [names.attribution + t("：", ": ") + names.credit(before.attribution) + " → " + names.credit(after.attribution)] : []),
    ...(before.window_days !== after.window_days ? [names.window_days + t("：", ": ") + names.days(before.window_days) + " → " + names.days(after.window_days)] : []),
  ];
  const items = query.data?.items ?? [];
  return (
    <Section flush title={t("修改记录", "Changes")}>
      {query.error ? (
        <div className="p-4">
          <ErrorAlert error={query.error} />
        </div>
      ) : (
        <List loading={query.isLoading} empty={!items.length && t("还没有在这里修改过。", "Nothing was changed here yet.")}>
          {items.map((change) => {
            const differences = told(change);
            return (
              <ListItem key={change.revision} className="flex-col items-start justify-center gap-1">
                <p className="text-xs break-all text-muted-foreground">
                  {new Date(change.changed_at).toLocaleString()} · {change.actor}
                </p>
                {(differences.length ? differences : [t("保存了相同的内容", "Saved without a difference")]).map((line) => (
                  <p key={line} className="break-all">{line}</p>
                ))}
              </ListItem>
            );
          })}
        </List>
      )}
      <Pager page={page(query.data?.next_cursor)} />
    </Section>
  );
}
