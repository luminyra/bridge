import { usePagePath } from "@luminyra/console/records";
import { Shell } from "@luminyra/console/shell";
import { UserMenu } from "@luminyra/console/user-menu";
import { Outlet } from "@tanstack/react-router";
import { lazy, useState } from "react";
import { useTranslation } from "react-i18next";

import { showServiceCode } from "@/lib/text";
import { AppSwitcher } from "@/components/layout/app-switcher";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppsProvider } from "@/context/apps";
import { PanelContext } from "@/context/embedding";
import { useServices } from "@/context/services";
import { useSession } from "@/context/session";
import { NoAccess } from "@/features/auth/no-access";
import { Shortcuts, useShortcuts } from "@/hooks/use-shortcuts";
import { main } from "@/lib/sessions";
import { serviceOf } from "@/router";

// The command menu is its own chunk, loaded the first time it opens.
const CommandMenu = lazy(() => import("@/components/layout/command-menu"));

// Layout is the signed-in console: the rail of services and the pages of the
// one that is open, the top bar, and the page.
export function Layout() {
  const { t, i18n } = useTranslation();
  const showCode = showServiceCode(i18n);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const pathname = usePagePath();
  const services = useServices();
  const service = services.find((s) => s.name === serviceOf(pathname));
  const current = service?.standing === "open" ? service : undefined;
  const shortcuts = useShortcuts(current?.name);
  if (services.length === 0) return <NoAccess />;
  return (
    <AppsProvider>
      <Shortcuts value={shortcuts}>
        <PanelContext value={panel}>
          <Shell width="15.5rem" page={serviceOf(pathname) ?? pathname} sidebar={<AppSidebar />} scope={service?.of !== "platform" && <AppSwitcher />} menu={CommandMenu} user={<NavUser />}>
            {current && <div className="deck-section-nav mb-5 min-w-0">
              <div className="mb-2 flex items-baseline gap-2.5"><span className="text-2xl font-semibold tracking-tight">{t(`services.${current.name}.name`)}</span>{showCode && <code className="text-sm text-muted-foreground">{current.name}</code>}</div>
              <nav aria-label={t("nav.servicePages", { name: t(`services.${current.name}.name`) })} ref={setPanel} className="min-w-0 empty:hidden" />
            </div>}
            <Outlet />
          </Shell>
        </PanelContext>
      </Shortcuts>
    </AppsProvider>
  );
}

// NavUser is the top bar's menu of whoever signed in, by what ward's token
// says of them.
function NavUser() {
  const { config, signOut } = useSession();
  const claims = main.claims();
  const said = (claim: string) => (typeof claims[claim] === "string" ? (claims[claim] as string) : "");
  const host = new URL(config.issuer).host;
  const name = said("name") || said("preferred_username") || said("email") || said("sub") || "—";
  return <UserMenu who={{ name, line: host, details: [said("email"), host].filter(Boolean) }} onSignOut={signOut} />;
}
