import { Row, Settings } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import type { TFunction } from "i18next";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useFieldArray, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { SelectField, SwitchField, TextField } from "@/components/fields";
import { platformValues, policyPatch, policyValues, setPatch, setValues, siteValues } from "@/lib/managed";

import type { FormDef, FormProps } from "./form-def";
import { nameField } from "./validators";

type Policy = ReturnType<typeof policyValues>;
type SiteSet = ReturnType<typeof setValues>;
const text = z.string();

function policySchema(t: TFunction) {
  return z.object({
    name: nameField(t),
    platform_header: text, version_header: text, platform_query: text, version_query: text,
    unversioned: text, unknown_platform: text, upgrade_url: text,
    platforms: z.array(z.object({
      name: nameField(t).max(32), original: text, minimum: text.trim().min(1, t("form.required")), recommended: text, upgrade_url: text,
    })).min(1).max(32).superRefine((rows, ctx) => {
      const names = new Set<string>();
      rows.forEach(({ name }, i) => {
        if (names.has(name)) ctx.addIssue({ code: "custom", path: [i, "name"], message: t("client_policies.duplicate") });
        names.add(name);
      });
    }),
  });
}

function PolicyFields({ control, creating }: FormProps<Policy>) {
  const { t } = useTranslation();
  const platforms = useFieldArray({ control, name: "platforms" });
  const options = ["", "allow", "refuse"].map((value) => ({ value, label: value === "" ? t("client_policies.defaultAllow") : value === "allow" ? t("client_policies.allow") : t("client_policies.refuse") }));
  return (
    <Settings>
      <Row title={t("client_policies.source")} description={t("client_policies.sourceNote")}>
        <div className="grid gap-5 sm:grid-cols-2">
          {creating && <TextField control={control} name="name" label={t("common.name")} description={t("form.nameNote")} mono className="sm:col-span-2" />}
          <TextField control={control} name="platform_header" label={t("client_policies.platform_header")} placeholder="X-Client-Platform" mono />
          <TextField control={control} name="version_header" label={t("client_policies.version_header")} placeholder="X-Client-Version" mono />
          <TextField control={control} name="platform_query" label={t("client_policies.platform_query")} placeholder="client_platform" mono />
          <TextField control={control} name="version_query" label={t("client_policies.version_query")} placeholder="client_version" mono />
          <SelectField control={control} name="unversioned" label={t("client_policies.unversioned")} items={options} />
          <SelectField control={control} name="unknown_platform" label={t("client_policies.unknown_platform")} items={options} />
          <TextField control={control} name="upgrade_url" label={t("client_policies.upgrade_url")} className="sm:col-span-2" />
        </div>
      </Row>
      <Row title={t("client_policies.summary")}>
        <div className="flex flex-col gap-4">
          {platforms.fields.map((field, i) => (
            <div key={field.id} className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
              <TextField control={control} name={`platforms.${i}.name`} label={t("client_policies.platform")} placeholder="ios" mono />
              <TextField control={control} name={`platforms.${i}.upgrade_url`} label={t("client_policies.upgrade_url")} />
              <TextField control={control} name={`platforms.${i}.minimum`} label={t("client_policies.minimum")} placeholder="1.0" mono />
              <TextField control={control} name={`platforms.${i}.recommended`} label={t("client_policies.recommended")} mono />
              {platforms.fields.length > 1 && <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => platforms.remove(i)}><X />{t("common.remove")}</Button>}
            </div>
          ))}
          <Button type="button" variant="outline" className="w-fit" disabled={platforms.fields.length >= 32} onClick={() => platforms.append(platformValues())}><Plus />{t("client_policies.addPlatform")}</Button>
        </div>
      </Row>
    </Settings>
  );
}

export const clientPolicyForm: FormDef<Policy> = {
  schema: policySchema, values: policyValues, patch: policyPatch, Fields: PolicyFields,
  fields: { name: "name", platform_header: "platform_header", version_header: "version_header", platform_query: "platform_query", version_query: "version_query", upgrade_url: "upgrade_url", unversioned: "unversioned", unknown_platform: "unknown_platform" },
};

function setSchema(t: TFunction) {
  const limit = text.trim().refine((v) => !v || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v))), t("form.number"));
  return z.object({
    name: nameField(t), max_body_bytes: limit,
    sites: z.array(z.object({
      index: z.number(), host: text, method: text, path: text, action: z.enum(["gateway", "deny", "redirect"]),
      max_body_bytes: limit, status: text, target: text, rewrite: text, prefix: text, strip: text, append_path: z.boolean(), trim_slash: z.boolean(), drop_query: z.boolean(),
    }).superRefine((s, ctx) => {
      if (s.action === "redirect" && !s.append_path && !s.target) ctx.addIssue({ code: "custom", path: ["target"], message: t("form.required") });
      if (s.action !== "gateway" && s.status && s.status !== "0" && !(s.action === "deny" ? /^[45]\d\d$/ : /^30[12378]$/).test(s.status)) {
        ctx.addIssue({ code: "custom", path: ["status"], message: t("site_sets.invalidStatus") });
      }
    })).min(1),
  });
}

function SiteFields({ control, creating }: FormProps<SiteSet>) {
  const { t } = useTranslation();
  const rules = useFieldArray({ control, name: "sites" });
  const sites = useWatch({ control, name: "sites" });
  const actions = (["gateway", "deny", "redirect"] as const).map((value) => ({ value, label: t(`site_sets.${value}`) }));
  return (
    <Settings>
      <Row title={t("kinds.site_set")} description={t("site_sets.description")}>
        <div className="grid gap-5 sm:grid-cols-2">
          {creating && <TextField control={control} name="name" label={t("common.name")} description={t("form.nameNote")} mono />}
          <TextField control={control} name="max_body_bytes" label={t("site_sets.max")} mono />
        </div>
      </Row>
      <Row title={t("site_sets.summary")} description={t("site_sets.order")}>
        <div className="flex flex-col gap-4">
          {rules.fields.map((field, i) => (
            <div key={field.id} className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
              <div className="flex items-center gap-2 sm:col-span-2">
                <span className="mr-auto tabular-nums">#{i + 1}</span>
                <Button type="button" size="icon" variant="ghost" aria-label={t("site_sets.up")} disabled={!i} onClick={() => rules.move(i, i - 1)}><ArrowUp /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label={t("site_sets.down")} disabled={i === rules.fields.length - 1} onClick={() => rules.move(i, i + 1)}><ArrowDown /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label={t("common.remove")} disabled={rules.fields.length === 1} onClick={() => rules.remove(i)}><X /></Button>
              </div>
              <TextField control={control} name={`sites.${i}.host`} label={t("site_sets.host")} mono />
              <TextField control={control} name={`sites.${i}.method`} label={t("site_sets.method")} mono />
              <TextField control={control} name={`sites.${i}.path`} label={t("site_sets.path")} mono placeholder="^/api/" />
              <TextField control={control} name={`sites.${i}.max_body_bytes`} label={t("site_sets.max")} mono />
              <SelectField control={control} name={`sites.${i}.action`} label={t("site_sets.action")} items={actions} />
              {sites[i]?.action === "gateway" && <>
                <TextField control={control} name={`sites.${i}.rewrite`} label={t("site_sets.rewrite")} mono />
                <TextField control={control} name={`sites.${i}.prefix`} label={t("site_sets.prefix")} mono />
              </>}
              {sites[i]?.action !== "gateway" && <TextField control={control} name={`sites.${i}.status`} label={t("site_sets.status")} mono />}
              {sites[i]?.action === "redirect" && <>
                <TextField control={control} name={`sites.${i}.target`} label={t("site_sets.target")} className="sm:col-span-2" mono />
                <SwitchField control={control} name={`sites.${i}.append_path`} label={t("site_sets.append_path")} />
                {sites[i]?.append_path && <TextField control={control} name={`sites.${i}.strip`} label={t("site_sets.strip")} mono />}
                {sites[i]?.append_path && <SwitchField control={control} name={`sites.${i}.trim_slash`} label={t("site_sets.trim_slash")} />}
                <SwitchField control={control} name={`sites.${i}.drop_query`} label={t("site_sets.drop_query")} />
              </>}
            </div>
          ))}
          <Button type="button" variant="outline" className="w-fit" onClick={() => rules.append(siteValues())}><Plus />{t("site_sets.addRule")}</Button>
        </div>
      </Row>
    </Settings>
  );
}

export const siteSetForm: FormDef<SiteSet> = {
  schema: setSchema, values: setValues, patch: setPatch, Fields: SiteFields,
  fields: { name: "name", max_body_bytes: "max_body_bytes" },
};
