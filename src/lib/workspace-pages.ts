import { Blocks, LayoutDashboard, LayoutGrid, UserSearch, type LucideIcon } from "lucide-react";

import type { Name } from "../places";

interface WorkspacePage {
  to: "/" | "/services" | "/apps" | "/people";
  label: "nav.pages.home" | "nav.directory" | "nav.pages.apps" | "nav.pages.people";
  icon: LucideIcon;
  value: string;
  keywords: string[];
}

const pages: WorkspacePage[] = [
  { to: "/", value: "home", label: "nav.pages.home", icon: LayoutDashboard, keywords: ["home", "overview", "概览"] },
  { to: "/services", value: "directory", label: "nav.directory", icon: Blocks, keywords: ["services", "directory", "服务目录"] },
  { to: "/apps", value: "apps", label: "nav.pages.apps", icon: LayoutGrid, keywords: ["apps", "应用"] },
  { to: "/people", value: "people", label: "nav.pages.people", icon: UserSearch, keywords: ["users", "people", "查用户"] },
];

// The sidebar and command menu expose the same workspace pages to an operator.
export function workspacePages(services: { name: Name }[], ward: boolean | undefined) {
  return pages.filter(({ to }) => {
    if (to === "/people") return ward;
    if (to === "/apps") return services.length > 0;
    return true;
  });
}
