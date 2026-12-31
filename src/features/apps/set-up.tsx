import { zodResolver } from "@hookform/resolvers/zod";
import { CheckList } from "@luminyra/console/check-list";
import { FormDialog } from "@luminyra/console/form-dialog";
import { FormField } from "@luminyra/console/form-field";
import { Button } from "@luminyra/console/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@luminyra/console/ui/dialog";
import { Spinner } from "@luminyra/console/ui/spinner";
import { Circle, CircleAlert, CircleCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { type Kept, useReread } from "@/context/keepers";
import { useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { giveKey, type KeeperName, serve } from "@/lib/keepers";
import { type Plan, type Progress, runner, type StepID, stepsOf } from "@/lib/set-up";
import { type App, closeSignUp, makeReadKey, setAppIcon } from "@/lib/ward-api";

// Job is an app to set up, and where.
export interface Job {
  app: App;
  close: boolean;
  // shared says that it joined the users of another app.
  shared?: boolean;
  legacyTill: boolean;
  icon?: string;
  services: KeeperName[];
}

// Choose picks the services that an app is to be set up in.
export function Choose({ services, initial = [], onChoose, onClose }: { services: Kept[]; initial?: KeeperName[]; onChoose: (names: KeeperName[]) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const ward = useWard();
  const form = useForm({ resolver: zodResolver(z.object({ services: z.array(z.string()).min(1, { error: () => t("apps.pickOne") }) })), defaultValues: { services: initial as string[] } });
  return (
    <FormDialog form={form} open onOpenChange={(open) => !open && onClose()} title={t("apps.setUp")} description={t(ward ? "apps.keyHint" : "apps.noKeyHint")} submitLabel={t("apps.setUpDo")} done={null} onSubmit={async (v) => {
      if (v.services.some((name) => !services.some((s) => s.name === name))) throw new Error(t("apps.changedChoice"));
      onChoose(v.services as KeeperName[]);
    }}>
      <FormField control={form.control} name="services" label={t("nav.services")}>
        {(field) => <CheckList value={field.value} onChange={field.onChange} items={services.map((s) => ({ value: s.name, label: t(`services.${s.name}.name`), hint: t(`services.${s.name}.about`) }))} />}
      </FormField>
    </FormDialog>
  );
}

// SetUp does the job as it opens and shows how far it is. It stays open while
// calls are under way; what failed can be tried again, and only that is.
export function SetUp({ job, onClose }: { job: Job; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { config } = useSession();
  // The key is made at ward, by whoever may.
  const ward = useWard();
  const reread = useReread();
  const app = job.app.appId;
  const [plan] = useState<Plan<KeeperName>>(() => ({ close: job.close, icon: job.icon ? () => setAppIcon(config, app, job.icon!) : undefined, key: !!ward, services: job.services }));
  const [progress, setProgress] = useState<Progress<KeeperName>>({});
  const [run] = useState(() =>
    runner<KeeperName>(
      {
        close: () => closeSignUp(config, job.app, !!job.shared),
        makeKey: () => makeReadKey(config, app),
        serve: (name) => serve(config, name, app, i18n.language.startsWith("zh") ? "zh-CN" : "en", job.legacyTill),
        giveKey: (name, key) => giveKey(config, name, app, key, job.legacyTill),
      },
      plan,
      setProgress,
    ),
  );
  const [state, setState] = useState<"running" | "done" | "failed">("running");
  const go = useCallback(async () => {
    setState("running");
    const all = await run();
    await reread().catch(() => {});
    setState(all ? "done" : "failed");
  }, [run, reread]);
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    void go();
  }, [go]);
  const running = state === "running";
  const said = (id: StepID<KeeperName>) => {
    const [what, name] = id.split(" ") as ["close" | "icon" | "makeKey" | "serve" | "giveKey", KeeperName | undefined];
    return t(`apps.steps.${what}`, { name: name && t(`services.${name}.name`) });
  };
  return (
    <Dialog open onOpenChange={(open) => !open && !running && onClose()}>
      <DialogContent showCloseButton={!running} className="max-h-[90svh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("apps.settingUp", { name: job.app.name })}</DialogTitle>
          <DialogDescription role="status">{progress.close?.state === "failed" ? t("apps.closeFailed") : t(`apps.progress.${state}`)}</DialogDescription>
        </DialogHeader>
        <div className="-mx-6 overflow-y-auto px-6">
          <ul className="flex flex-col gap-3 text-sm">
            {stepsOf(plan).map((id) => {
              const step = progress[id] ?? { state: "waiting" as const };
              return (
                <li key={id} data-step={id} data-state={step.state} className="flex items-start gap-2.5">
                  {step.state === "done" ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> : step.state === "failed" ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" /> : step.state === "running" ? <Spinner className="mt-0.5 size-4 shrink-0" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  <span className="min-w-0">
                    <span className={step.state === "waiting" ? "text-muted-foreground" : undefined}>{said(id)}</span>
                    {step.error && <span className="block break-words text-destructive">{step.error}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {!running && progress["giveKey lark"]?.state === "done" && <p className="mt-4 text-sm text-pretty text-muted-foreground">{t("apps.larkKey")}</p>}
        </div>
        <DialogFooter>
          {state === "failed" && <Button variant="outline" onClick={() => void go()}>{t("apps.again")}</Button>}
          <Button disabled={running} onClick={onClose}>{t(state === "failed" ? "common.close" : "common.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
