import { useTranslation } from "react-i18next";

import { useWayName } from "@/components/icons";
import { useSession } from "@/context/session";

import type { App } from "./api";
import { type Way, waysOf } from "./sign-in-flow";

// useConsoleWays gives what to say before an app becomes next, if this console
// itself signs in at it and a way in goes: administrators may not get back in.
// Another device is no way back, as someone must be signed in there already.
export function useConsoleWays(): (app: App, next: App) => string | undefined {
  const { t } = useTranslation();
  const { config } = useSession();
  const name = useWayName();
  return (app, next) => {
    const names = (list: Way[]) => list.map(name).join(t("common.listComma"));
    const alone = (a: App) => waysOf(a).filter((w) => w.kind !== "device");
    const left = alone(next);
    const gone = alone(app).filter((w) => !left.some((l) => l.id === w.id));
    if (app.appId !== config.client_id || gone.length === 0) return undefined;
    return left.length ? t("ways.goneConsole", { ways: names(gone), left: names(left) }) : t("ways.goneConsoleAll", { ways: names(gone) });
  };
}
