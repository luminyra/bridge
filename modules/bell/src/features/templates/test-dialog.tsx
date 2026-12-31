import { zodResolver } from "@hookform/resolvers/zod";
import { FormField } from "@luminyra/console/form-field";
import { useResetOn } from "@luminyra/console/lib/use-reset-on";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Alert, AlertDescription } from "@luminyra/console/ui/alert";
import { Input } from "@luminyra/console/ui/input";
import { CircleCheck, CircleHelp, FilePen, Languages, Radio } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { FormDialog } from "@/components/form-dialog";
import { ChannelIcon, useChannelName } from "@/components/labels";
import { DataFields } from "@/features/templates/preview-pane";
import { api, ApiError, type App, type Channel, type Template, type TemplateContent, templatePath, type TestOutcome } from "@/lib/api";
import { languageName } from "@/lib/format";
import { required } from "@/lib/schemas";
import { localesOf, sampleOf, testableOf } from "@/lib/template";

type Source = "draft" | "live";
const schema = z.object({ source: z.enum(["draft", "live"]), channel: required, address: required, locale: required });

// TestDialog sends the saved draft, or the live version, to one address
// that the operator enters. A test carries an ID, and bell sends each ID
// once: the ID stays while nothing changes and no answer came, so that
// trying again after a lost answer sends nothing twice. The channels, locales
// and data to choose from are those of the content that is sent; published is
// that of the live version.
export function TestDialog({ app, template, live, published, dirty, channel, locale, data: sample, open, onOpenChange }: { app: App; template: Template; live: number; published?: TemplateContent; dirty: boolean; channel?: Channel; locale: string; data: Record<string, string>; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const channelName = useChannelName();
  const [typed, setData] = useState(sample);
  const [outcome, setOutcome] = useState<TestOutcome | null>(null);
  const attempt = useRef<{ id: string; of: string } | null>(null);
  const contents = { draft: template.content ?? {}, live: published ?? {} };
  const sources = (["draft", "live"] as const).filter((s) => testableOf(contents[s]).length > 0);
  // fit keeps a choice that a source has, and else takes its first.
  const fit = (source: Source, channel = "", locale = "") => {
    const [channels, locales] = [testableOf(contents[source]), localesOf(contents[source], app.defaultLocale)];
    return { channel: channels.includes(channel as Channel) ? channel : (channels[0] ?? ""), locale: locales.includes(locale) ? locale : app.defaultLocale };
  };
  const values = { source: sources[0] ?? "draft", address: "", ...fit(sources[0] ?? "draft", channel, locale) };
  const form = useForm({ resolver: zodResolver(schema), defaultValues: values });
  useResetOn(open, (open) => {
    if (!open) return;
    form.reset(values);
    setData(sample);
    setOutcome(null);
    attempt.current = null;
  });
  const content = contents[form.watch("source")];
  const data = sampleOf(content, typed);
  const picked = form.watch("channel") as Channel;
  const submit = async (v: z.infer<typeof schema>) => {
    setOutcome(null);
    const body = { version: v.source === "live" ? live : 0, revision: v.source === "live" ? "0" : template.revision, channel: v.channel, address: v.address, locale: v.locale, data };
    const of = JSON.stringify(body);
    if (attempt.current?.of !== of) attempt.current = { id: crypto.randomUUID(), of };
    const got = await api.post<TestOutcome>(templatePath(app.appId, template.name, ":sendTest"), { requestId: attempt.current.id, ...body });
    if (got.state === "TEST_STATE_FAILED") {
      attempt.current = null;
      throw new ApiError(0, t("test.failed"), "", got.error);
    }
    // An unknown outcome keeps its ID: asking again tells, and sends nothing.
    if (got.state === "TEST_STATE_SENT") attempt.current = null;
    setOutcome(got);
  };
  const note = outcome && (
    <Alert role="status">
      {outcome.state === "TEST_STATE_SENT" ? <CircleCheck className="text-success" /> : <CircleHelp className="text-warning" />}
      <AlertDescription>{outcome.state === "TEST_STATE_SENT" ? outcome.providerId ? t("test.sentAs", { id: outcome.providerId }) : t("test.sent") : t("test.unknown")}</AlertDescription>
    </Alert>
  );
  return (
    <FormDialog form={form} open={open} onOpenChange={(next) => next || onOpenChange(false)} title={t("templates.test")} description={t("test.hint")} submitLabel={t("test.send")} cancelLabel={outcome ? t("common.close") : undefined} done={null} stay note={note} onSubmit={submit}>
      {live > 0 && sources.includes("live") && (
        <FormField control={form.control} name="source" label={t("test.what")} description={dirty ? t("test.unsaved") : undefined}>
          {(field) => <SelectDropdown id={field.id} value={field.value} onChange={(source) => {
            field.onChange(source);
            const next = fit(source as Source, form.getValues("channel"), form.getValues("locale"));
            form.setValue("channel", next.channel);
            form.setValue("locale", next.locale);
          }} items={[{ value: "draft", icon: <FilePen />, label: t("test.draft") }, { value: "live", icon: <Radio />, label: t("templates.live", { version: live }) }].filter((s) => sources.includes(s.value as Source))} />}
        </FormField>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField control={form.control} name="channel" label={t("fields.channel")}>
          {(field) => <SelectDropdown id={field.id} value={field.value} onChange={field.onChange} items={testableOf(content).map((c) => ({ value: c, icon: <ChannelIcon channel={c} />, label: channelName(c) }))} />}
        </FormField>
        <FormField control={form.control} name="locale" label={t("fields.locale")}>
          {(field) => <SelectDropdown id={field.id} value={field.value} onChange={field.onChange} items={localesOf(content, app.defaultLocale).map((l) => ({ value: l, icon: <Languages />, label: languageName(l) }))} />}
        </FormField>
      </div>
      <FormField control={form.control} name="address" label={t("test.address")} description={t(picked === "CHANNEL_EMAIL" ? "test.toEmail" : picked === "CHANNEL_SMS" ? "test.toPhone" : picked === "CHANNEL_WECHAT" ? "test.toFollower" : "test.toChat")}>
        {(field) => <Input {...field} autoComplete="off" spellCheck={false} placeholder={picked === "CHANNEL_EMAIL" ? "me@example.com" : picked === "CHANNEL_SMS" ? "+8613800138000" : undefined} />}
      </FormField>
      {Object.keys(data).length > 0 && <DataFields data={data} onChange={(d) => setData({ ...typed, ...d })} />}
    </FormDialog>
  );
}
