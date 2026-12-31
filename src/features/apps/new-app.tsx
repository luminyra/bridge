import { needsClosure } from "@luminyra/console/lib/registration";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckList } from "@luminyra/console/check-list";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { AccountChoice, accountSource, CreateIcon } from "@luminyra/console/app-creation";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { Switch } from "@luminyra/console/ui/switch";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useKept } from "@/context/keepers";
import { useSession } from "@/context/session";
import { CallError } from "@/lib/call";
import type { KeeperName } from "@/lib/keepers";
import { type App, createApp } from "@/lib/ward-api";

import { type Job, SetUp } from "./set-up";

const schema = z.object({ name: z.string().trim().min(1), share: z.string(), icon: z.string(), open: z.boolean(), services: z.array(z.string()) });

// NewApp makes an app at ward and sets it up in the services that are picked.
export function NewApp({ apps, visibleApps }: { apps: App[]; visibleApps: App[] }) {
  const { t } = useTranslation();
  const { config } = useSession();
  const navigate = useNavigate();
  const services = useKept().filter((s) => s.allowed);
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState<Job>();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: "", share: "", icon: "", open: false, services: [] as string[] } });
  const name = form.watch("name");
  const icon = form.watch("icon");
  const share = form.watch("share");
  const show = (app: string) => void navigate({ to: "/apps/$app", params: { app } });
  return (
    <>
      <FormDialog
        form={form}
        trigger={<Button><Plus />{t("apps.create")}</Button>}
        open={open}
        onOpenChange={(next) => { if (next) form.reset(); setOpen(next); }}
        title={t("apps.create")}
        description={t("apps.createHint")}
        submitLabel={t("common.create")}
        done={t("apps.created")}
        onSubmit={async (v) => {
          if (v.icon && !v.icon.startsWith("data:")) throw new Error(t("appCreation.fixIcon"));
          const member = accountSource(apps, v.share);
          if (member === undefined) throw new Error(t("appCreation.choose"));
          if (v.services.some((name) => !services.some((s) => s.name === name))) throw new Error(t("apps.changedChoice"));
          const app = await createApp(config, v.name, member, !v.open).catch((e: unknown) => {
            // Without an answer the app may be there: making another by trying
            // again would be worse than a look at the list.
            throw e instanceof CallError && (e.lost || [502, 504].includes(e.status)) ? new Error(t("apps.maybeMade")) : e;
          });
          // Older servers may ignore closeSignUp. Unless the reply confirms
          // that sign-up is closed, close it before provisioning anything.
          const close = !v.open && needsClosure(app, !!member);
          if (!close && !v.services.length && !v.icon) show(app.appId);
          else setJob({ app, close, shared: !!member, icon: v.icon, legacyTill: services.some((s) => s.legacyTill), services: v.services as KeeperName[] });
        }}
      >
        <FormField control={form.control} name="name" label={t("common.name")}>
          {(field) => <Input {...field} autoComplete="off" />}
        </FormField>
        <CreateIcon name={name} value={icon} onChange={(v) => form.setValue("icon", v)} />
        <AccountChoice apps={apps} visibleApps={visibleApps} value={share} onChange={(v) => form.setValue("share", v)} />
        <FormField control={form.control} name="open" label={t("apps.signUp")} description={t("appCreation.signUpHint")}>
          {(field) => <Switch id={field.id} className="w-8!" checked={field.value} onCheckedChange={field.onChange} />}
        </FormField>
        {services.length > 0 && (
          <FormField control={form.control} name="services" label={t("apps.setUp")} description={t("apps.keyHint")}>
            {(field) => <CheckList value={field.value} onChange={field.onChange} items={services.map((s) => ({ value: s.name, label: t(`services.${s.name}.name`), hint: t(`services.${s.name}.about`) }))} />}
          </FormField>
        )}
      </FormDialog>
      {job && <SetUp job={job} onClose={() => { setJob(undefined); show(job.app.appId); }} />}
    </>
  );
}
