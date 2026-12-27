import { usePagePath } from "@luminyra/console/records";
import { Shell } from "@luminyra/console/shell";
import { UserMenu } from "@luminyra/console/user-menu";
import { Outlet } from "@tanstack/react-router";
import { lazy, useState } from "react";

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
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const pathname = usePagePath();
  const services = useServices();
  const current = services.find((s) => s.name === serviceOf(pathname) && s.standing === "open");
  const shortcuts = useShortcuts(current?.name);
  if (services.length === 0) return <NoAccess />;
  return (
    <AppsProvider>
      <Shortcuts value={shortcuts}>
        <PanelContext value={panel}>
          <Shell width="17.5rem" page={serviceOf(pathname) ?? pathname} sidebar={<AppSidebar panel={setPanel} />} menu={CommandMenu} user={<NavUser />}>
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
