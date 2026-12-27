import { useBlocker, useMatches, useRouter } from "@tanstack/react-router";
import type { RefObject } from "react";
import { useTranslation } from "react-i18next";

import { ConfirmDialog } from "./confirm-dialog";
import { useInRecord, usePagePath } from "./records";

const appOf = (search: unknown) => (search as { app?: string }).app;

// Unsaved asks before a page, or the record in a dialog, is left with
// something typed in it: by a link, by Back, by Escape, by a press outside or
// for another app in the address. A page is not left by a record that opens or
// closes over it. dirty may be a function, for what is only known when it is
// asked. saved is set by a form that goes on by itself once it is saved.
export function Unsaved({ dirty, saved }: { dirty: boolean | (() => boolean); saved?: RefObject<boolean> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const inRecord = useInRecord();
  const page = useMatches({ select: (m): string => m.findLast((r) => !r.staticData.record)?.routeId ?? "" });
  const path = usePagePath();
  const unsaved = () => (typeof dirty === "function" ? dirty() : dirty) && !saved?.current;
  const stays = (next: { routeId: string; pathname: string }) => {
    if (next.pathname === path) return true;
    const route = (router.routesById as Record<string, { options: { staticData?: { record?: boolean } }; parentRoute?: { id: string } }>)[next.routeId];
    return !!route?.options.staticData?.record && route.parentRoute?.id === page && next.pathname.startsWith(`${path.replace(/\/$/, "")}/`);
  };
  const leaving = useBlocker({
    shouldBlockFn: ({ current, next }) => unsaved() && (appOf(current.search) !== appOf(next.search) || (current.pathname !== next.pathname && (inRecord || !stays(next)))),
    enableBeforeUnload: unsaved,
    withResolver: true,
  });
  return (
    <ConfirmDialog
      open={leaving.status === "blocked"}
      onOpenChange={(open) => !open && leaving.reset?.()}
      title={t("leaving.title")}
      description={t("leaving.description")}
      confirmLabel={t("leaving.confirm")}
      done={null}
      onConfirm={async () => leaving.proceed?.()}
    />
  );
}
