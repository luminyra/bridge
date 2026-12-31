import { ErrorAlert } from "@luminyra/console/error-alert";
import type { Module } from "@luminyra/console/embed";
import { Button } from "@luminyra/console/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@luminyra/console/ui/dialog";
import { Textarea } from "@luminyra/console/ui/textarea";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApps } from "@/context/apps";
import { useByName } from "@/context/services";
import { useSession } from "@/context/session";
import { call, CallError } from "@/lib/call";
import { enrollmentPaths, mayEnroll, type EnrollmentService } from "@/lib/enrollment";
import { sessionOf } from "@/lib/sessions";

export function EnrollmentControl({ service, app }: { service: EnrollmentService; app: string }) {
  const shown = useByName(service);
  const { config } = useSession();
  const client = useQueryClient();
  const operator = client.getQueryData<{ who?: { canEnroll?: boolean; can_enroll?: boolean } }>(["who", service])?.who;
  // A key that is shown once must outlast the service's answers and the
  // renewals of the session.
  const [held, setHeld] = useState(false);
  if (!held && (shown?.standing !== "open" || !mayEnroll(service, operator))) return null;
  const session = sessionOf(config, service);
  const scope = JSON.stringify([config.services[service]?.server, session.claims().sub, service, app]);
  return <Control key={scope} service={service} app={app} scope={scope} onHold={setHeld} />;
}

type Status = { enabled: boolean; can_enroll: boolean };
function Control({ service, app, scope, onHold }: { service: EnrollmentService; app: string; scope: string; onHold: (held: boolean) => void }) {
  const { t } = useTranslation();
  const { config } = useSession();
  const { list } = useApps();
  const client = useQueryClient();
  const path = enrollmentPaths[service];
  const status = useQuery({
    queryKey: ["enrollment", scope],
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      try {
        const result = await call<Status>(config, service, path, { app_id: app });
        if (typeof result?.enabled !== "boolean" || typeof result.can_enroll !== "boolean") throw new Error(t("enrollment.invalid"));
        return result;
      } catch (error) {
        if (error instanceof CallError && [403, 404, 405].includes(error.status)) return null;
        throw error;
      }
    },
  });
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Error>();
  const pending = useRef(false),
    mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const refresh = () => {
    void status.refetch();
    void client.invalidateQueries({ queryKey: ["who", service], exact: true });
    void client.invalidateQueries({ queryKey: ["apps", service], exact: true });
    if (service === "beacon") void client.invalidateQueries({ queryKey: ["beacon-access"] });
    void client
      .getQueryData<Module>(["module", service])
      ?.refresh()
      .catch(() => {});
  };
  const close = () => {
    if (!pending.current) {
      if (secret) {
        onHold(false);
        refresh();
      }
      setSecret("");
      setProblem(undefined);
      setOpen(false);
    }
  };
  const enroll = async () => {
    if (pending.current || !status.data?.can_enroll || status.data.enabled || status.error) return;
    pending.current = true;
    onHold(true);
    let issued = false;
    setBusy(true);
    setProblem(undefined);
    try {
      // Keep a one-time Parley key out of mutation/query caches and persistent storage.
      const result = await call<{ enabled: boolean; backend_key?: string }>(
        config,
        service,
        path,
        {},
        { method: "POST", body: { app_id: app } },
      );
      if (result?.enabled !== true) throw new Error(t("enrollment.invalid"));
      if (mounted.current) {
        issued = service === "parley" && !!result.backend_key;
        if (issued) setSecret(result.backend_key!);
        else setOpen(false);
      }
    } catch (error) {
      if (mounted.current)
        setProblem(
          new Error(
            error instanceof CallError && error.lost
              ? t("enrollment.lost")
              : error instanceof Error
                ? error.message
                : t("enrollment.invalid"),
          ),
        );
    } finally {
      pending.current = false;
      if (mounted.current) {
        setBusy(false);
        if (!issued) onHold(false);
      }
      // With a key to save everything is read again once it is saved.
      if (!issued) refresh();
    }
  };
  const name = t(`services.${service}.name`);
  return (
    <div className="space-y-2 border-t pt-3 text-sm">
      {status.error ? (
        <>
          <ErrorAlert error={status.error} />
          <Button size="sm" variant="outline" onClick={refresh}>
            {t("apps.again")}
          </Button>
        </>
      ) : status.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : status.data?.enabled ? (
        <p role="status" className="font-medium">
          {t("enrollment.enabled")}
        </p>
      ) : status.data?.can_enroll ? (
        <Button
          size="sm"
          onClick={() => {
            setProblem(undefined);
            setOpen(true);
          }}
        >
          {t("enrollment.activate", { name })}
        </Button>
      ) : (
        <p className="text-muted-foreground">{t("enrollment.unavailable")}</p>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && !secret) close();
        }}
      >
        <DialogContent showCloseButton={!busy && !secret}>
          <DialogTitle>{t(secret ? "enrollment.keyTitle" : "enrollment.activate", { name })}</DialogTitle>
          <DialogDescription>
            {secret ? t("enrollment.keyHint") : t("enrollment.confirm", { name, app: list.find((a) => a.appId === app)?.name ?? app })}
          </DialogDescription>
          <code className="break-all text-sm">{app}</code>
          {service === "parley" && !secret && <p className="text-sm">{t("enrollment.parleyHint")}</p>}
          {secret && (
            <Textarea
              readOnly
              spellCheck={false}
              aria-label={t("enrollment.keyTitle")}
              className="min-h-16 p-2 font-mono text-sm"
              value={secret}
              onFocus={(e) => e.target.select()}
            />
          )}
          <ErrorAlert error={problem} />
          <DialogFooter>
            {secret ? (
              <Button onClick={close}>{t("enrollment.saved")}</Button>
            ) : (
              <>
                <Button variant="outline" disabled={busy} onClick={close}>
                  {t("common.cancel")}
                </Button>
                <Button
                  disabled={busy || status.isFetching || !!status.error || !status.data?.can_enroll || status.data.enabled}
                  onClick={() => void enroll()}
                >
                  {t("enrollment.confirmAction")}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
