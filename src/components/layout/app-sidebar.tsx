import { Sidebar as SidebarRoot, SidebarRail } from "@luminyra/console/ui/sidebar";
import { useLocation } from "@tanstack/react-router";

import { ServiceRail } from "@/components/layout/service-rail";
import { useServices, useWard } from "@/context/services";
import { workspacePages } from "@/lib/workspace-pages";
import { serviceGroups } from "@/lib/navigation";
import { serviceOf } from "@/router";

export function AppSidebar() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const services = useServices();
  const ward = useWard();
  return (
    <SidebarRoot collapsible="icon" role="navigation">
      <ServiceRail groups={serviceGroups(services)} open={serviceOf(pathname)} pathname={pathname} pages={workspacePages(services, ward)} />
      <SidebarRail className="w-2 group-data-[side=left]:right-0 after:start-auto after:end-0 ltr:translate-x-0" />
    </SidebarRoot>
  );
}
