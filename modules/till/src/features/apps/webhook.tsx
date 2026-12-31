import { Timer } from "lucide-react";
import { CheckList } from "@luminyra/console/check-list";
import { SecretDialog } from "@luminyra/console/secret-dialog";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { Row } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Field, FieldLabel } from "@luminyra/console/ui/field";
import { Input } from "@luminyra/console/ui/input";
import { Switch } from "@luminyra/console/ui/switch";
import { When } from "@luminyra/console/when";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { useMaySetUp } from "@/context/session";
import { api, ApiError, appPath, type AppSettings } from "@/lib/api";
import { time } from "@/lib/format";
import { toldOnce } from "@/lib/idempotency";
import { choicesOf, eventGroups } from "@/lib/offers";

import { Edited } from "./edited";

// Webhook is where the app's events go, and the secret that signs them.
export function Webhook({ app: a }: { app: AppSettings }) {
  const { t } = useTranslation();
  const may = useMaySetUp();
  const id = useId();
  const [made, setMade] = useState<string | null>(null);
  // asking is the revision of the app that the question is about.
  const [asking, setAsking] = useState<number | null>(null);
  const [overlap, setOverlap] = useState("24");
  const value = { webhook_enabled: a.webhook_enabled, webhook_url: a.webhook_url, webhook_types: a.webhook_types };
  const groups = [...eventGroups, ...a.webhook_types.filter((x) => !eventGroups.includes(x))];
  const rotate = async () => {
    try {
      // By the revision till refuses to replace the secret twice. It is in the
      // URL, where a till that does not know it lets it pass.
      const { secret } = await toldOnce(api.post<{ secret: string }>(appPath(a.id, `/webhook-secret?revision=${asking}`), { overlap_hours: a.webhook_secret_hint ? Number(overlap) : 0 }), t("apps.secretUnsure"));
      setMade(secret);
    } catch (e) {
      // Without a status, so that the page reads the app again.
      if (e instanceof ApiError && e.code === "TILL_SETTINGS_CHANGED") throw new Error(t("apps.secretChanged"), { cause: e });
      throw e;
    }
  };
  return (
    <>
      <Row title={t("apps.webhookSecret")} description={t("apps.webhookSecretHint")}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={a.webhook_secret_hint ? "mr-1 font-mono text-[13px]" : "mr-1 text-muted-foreground"}>{a.webhook_secret_hint || t("apps.noSecret")}</span>
          {may && <Button size="sm" variant="outline" onClick={() => setAsking(a.revision)}>{t(a.webhook_secret_hint ? "apps.rotate" : "apps.makeSecret")}</Button>}
          {a.webhook_old_until && <span className="w-full text-muted-foreground">{t("apps.oldSecret")} <When value={a.webhook_old_until} /></span>}
        </div>
      </Row>
      <Edited key={`webhook ${JSON.stringify(value)}`} title={t("apps.webhook")} description={t("apps.webhookHint")} value={value} onSave={(v) => api.put(appPath(a.id), choicesOf(a, v))}>
        {(v, set) => (
          <>
            <Field orientation="horizontal" className="justify-between">
              <FieldLabel htmlFor={`${id}-on`}>{t("apps.webhookSend")}</FieldLabel>
              <Switch id={`${id}-on`} disabled={!may} checked={v.webhook_enabled} onCheckedChange={(on) => set({ ...v, webhook_enabled: on })} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-url`}>{t("apps.webhookUrl")}</FieldLabel>
              <Input id={`${id}-url`} disabled={!may} spellCheck={false} autoComplete="off" placeholder="https://shop.example.com/hooks/till" value={v.webhook_url} onChange={(e) => set({ ...v, webhook_url: e.target.value })} />
            </Field>
            {may ? (
              <CheckList value={v.webhook_types.length ? v.webhook_types : groups} onChange={(x) => set({ ...v, webhook_types: x.length === groups.length ? [] : x })} items={groups.map((g) => ({ value: g, label: eventGroups.includes(g) ? t(`eventGroup.${g.slice(0, -2) as "payment"}`) : g, hint: g }))} />
            ) : (
              <span className="text-sm">{v.webhook_types.join(" · ") || t("apps.everyEvent")}</span>
            )}
          </>
        )}
      </Edited>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        tone={a.webhook_secret_hint ? "danger" : "default"}
        title={t(a.webhook_secret_hint ? "apps.rotate" : "apps.makeSecret")}
        description={t(a.webhook_secret_hint ? "apps.rotateConfirm" : "apps.makeSecretConfirm")}
        confirmLabel={t(a.webhook_secret_hint ? "apps.rotate" : "apps.makeSecret")}
        done={null}
        onConfirm={rotate}
      >
        {a.webhook_old_until && <p className="text-sm text-pretty text-destructive">{t("apps.rotateAgain", { time: time(a.webhook_old_until) })}</p>}
        {a.webhook_secret_hint && (
          <Field>
            <FieldLabel htmlFor={`${id}-overlap`}>{t("apps.overlap")}</FieldLabel>
            <SelectDropdown icon={<Timer />} id={`${id}-overlap`} value={overlap} onChange={setOverlap} items={[0, 1, 24, 72, 168].map((h) => ({ value: String(h), label: t(`overlap.${h as 0}`) }))} />
          </Field>
        )}
      </ConfirmDialog>
      <SecretDialog value={made} title={t("apps.secretMade")} description={t("apps.secretMadeHint")} onClose={() => setMade(null)} />
    </>
  );
}
