import { ErrorAlert } from "@luminyra/console/error-alert";
import { Button } from "@luminyra/console/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@luminyra/console/ui/dialog";
import { Input } from "@luminyra/console/ui/input";
import { Spinner } from "@luminyra/console/ui/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { api } from "@/lib/api";
import { approval, type Device } from "@/lib/device";

// GrokLink links a Grok subscription by device authorization: weir starts
// it, the admin approves on xAI's page, and the console asks weir every
// few seconds until xAI reports the approval.
export function GrokLink({ path }: { path: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [device, setDevice] = useState<(Device & { until: number }) | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const start = useMutation({
    meta: { inline: true, invalidates: false },
    mutationFn: async () => {
      const popup = window.open("about:blank", "_blank");
      if (popup) popup.opener = null;
      try {
        const d = await api.post<Device>(`${path}/oauth/start`, {});
        // A script in the address would run as this console.
        if (new URL(d.authorization_url).protocol !== "https:") throw new Error(t("providers.badAuthorization"));
        popup?.location.replace(d.authorization_url);
        return { ...d, until: Date.now() + d.expires_in * 1000 };
      } catch (e) {
        popup?.close();
        throw e;
      }
    },
    onSuccess: (d) => {
      setDevice(d);
      setDone(false);
      setError(null);
    },
  });
  useEffect(() => {
    if (!open || !device || done) return;
    const stop = new AbortController();
    const ask = () => api.post<{ status?: string }>(`${path}/oauth/complete`, label.trim() ? { label: label.trim() } : {});
    const fail = (e: Error) => {
      setError(e);
      setDevice(null);
    };
    approval(ask, device.interval, device.until, stop.signal).then(
      (approved) => {
        if (stop.signal.aborted) return;
        if (!approved) return fail(new Error(t("providers.grokExpired")));
        setDone(true);
        void qc.invalidateQueries();
      },
      (e: Error) => {
        if (stop.signal.aborted) return;
        fail(e);
        // An approval whose answer was lost has linked the account.
        void qc.invalidateQueries();
      },
    );
    return () => stop.abort();
  }, [open, device, done, path, label, qc, t]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setLabel("");
          setDevice(null);
          setDone(false);
          setError(null);
          start.reset();
        }
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        <Link2 data-icon="inline-start" />
        {t("providers.linkGrok")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("providers.linkGrok")}</DialogTitle>
          <DialogDescription>{t("providers.grokNote")}</DialogDescription>
        </DialogHeader>
        <label className="grid gap-2 text-sm">
          {t("providers.accountLabel")}
          <Input value={label} disabled={!!device} placeholder="key-1" onChange={(e) => setLabel(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={start.isPending || done} onClick={() => start.mutate()}>
            {start.isPending && <Spinner />}
            {device ? t("providers.newLink") : t("providers.makeLink")}
          </Button>
          {device && !done && (
            <a className="inline-flex items-center gap-1 text-sm text-link hover:underline" href={device.authorization_url} target="_blank" rel="noreferrer">
              {t("providers.openAuthorization")}
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {device && !done && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            {t("providers.grokWaiting", { code: device.user_code })}
          </p>
        )}
        {done && <p className="text-sm">{t("providers.grokLinked")}</p>}
        <ErrorAlert error={start.error ?? error} />
      </DialogContent>
    </Dialog>
  );
}
