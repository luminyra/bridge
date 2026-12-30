import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import type { Module } from "@luminyra/console/embed";
import { moreLink } from "@luminyra/console/overview";
import { Button } from "@luminyra/console/ui/button";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Kept } from "@/context/keepers";
import { useSession } from "@/context/session";
import type { Credential } from "@/lib/credential";
import { giveKey, type KeeperName, readCredential } from "@/lib/keepers";
import { makeReadKey } from "@/lib/ward-api";

const keyOf = (name: KeeperName, app: string) => ["credential", name, app] as const;

interface Read {
  state: Credential | "checking" | "unknown";
  error?: Error;
  retry: () => void;
}

// Only read credentials for this app's enabled services. Enrollment lists do
// not distinguish a successful setup from one interrupted after enrollment.
export function useCredentials(services: Kept[], app?: string): Partial<Record<KeeperName, Read>> {
  const { config } = useSession();
  const requests = app ? services.filter((s) => !s.error && s.standing === "open" && s.apps?.[app] === "on").map((s) => ({ name: s.name, app })) : [];
  const reads = useQueries({ queries: requests.map(({ name, app }) => ({ queryKey: keyOf(name, app), queryFn: () => readCredential(config, name, app), staleTime: 15_000, retry: false })) });
  return Object.fromEntries(requests.map(({ name }, i) => {
    const q = reads[i];
    return [name, { state: q.error ? "unknown" : q.data ?? "checking", error: q.error ?? undefined, retry: () => void q.refetch() }];
  }));
}

export function RepairCredential({ service, app }: { service: Kept; app: string }) {
  const { config } = useSession();
  const client = useQueryClient();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const key = useRef<string | null>("");
  useEffect(() => {
    key.current = "";
    return () => { key.current = null; };
  }, []);
  const busy = useRef(false);
  const { name, legacyTill } = service;
  const repair = async () => {
    busy.current = true;
    try {
      // Read again on every attempt. A previous write whose reply was lost,
      // or another operator, may already have supplied the key.
      let state = await readCredential(config, name, app);
      if (state === "missing") {
        const issued = key.current || await makeReadKey(config, app);
        if (!issued?.startsWith("rk_")) throw new Error(t("apps.credentials.noKey"));
        if (key.current !== null) key.current = issued;
        await giveKey(config, name, app, issued, legacyTill);
        state = await readCredential(config, name, app);
      }
      if (state !== "ready") throw new Error(t("apps.credentials.notConfirmed"));
      key.current = "";
      client.setQueryData(keyOf(name, app), state);
      void client.getQueryData<Module>(["module", name])?.refresh().catch(() => {});
    } finally {
      busy.current = false;
    }
  };
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (busy.current) return;
        if (!next) key.current = "";
        setOpen(next);
      }}
      trigger={<Button type="button" variant="link" size="sm" className={moreLink}>{t("apps.credentials.repair")}</Button>}
      tone="default"
      title={t("apps.credentials.title", { name: t(`services.${name}.name`) })}
      description={t("apps.credentials.description")}
      confirmLabel={t("apps.credentials.confirm")}
      done={t("apps.credentials.ready")}
      invalidates={false}
      onConfirm={repair}
    />
  );
}
