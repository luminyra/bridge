import { DocumentTitle } from "@luminyra/console/console";
import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Module, useHost } from "@luminyra/console/embed";
import { Todo } from "@luminyra/console/overview";
import { NavGroups } from "@luminyra/console/sidebar";
import { NotFound } from "@luminyra/console/not-found";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { Activity, Bot, CircleAlert, History, ScrollText, Server } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Fleet } from "./api";
import { Dashboard } from "./dashboard";
import { FleetOverview } from "./overview";
import { FleetNodes } from "./nodes";
import { FleetHistory } from "./history";
import { useText } from "./text";

let fleet: Fleet;
export default {
  name: "fleet",
  async connect(connection) {
    fleet = new Fleet(connection);
  },
  refresh: () => fleet.refresh(),
  View() {
    const host = useHost()!;
    const t = useText();
    const path = useLocation({ select: l => l.pathname.replace(/\/$/, "") });
    const search = useLocation({ select: l => l.searchStr });
    const params = new URLSearchParams(search);
    const legacy = path === host.base && !!params.get("agent");
    useEffect(() => {
      if (legacy) host.history.replace(host.base + "/agents" + search);
    }, [legacy, host.history, host.base, search]);
    const pages = [
      { to: host.base, label: t("运行概览", "Operations overview"), icon: Activity },
      { to: host.base + "/agents", label: t("Agent", "Agents"), icon: Bot },
      { to: host.base + "/nodes", label: t("执行节点", "Execution nodes"), icon: Server },
      { to: host.base + "/tasks", label: t("任务历史", "Task history"), icon: History },
      { to: host.base + "/audit", label: t("操作审计", "Audit log"), icon: ScrollText },
    ];
    const page = legacy ? pages[1] : pages.find(p => p.to === path);
    if (!page) return <NotFound />;
    const detail = page === pages[1] && params.get("agent") ? params.get("agent") : page === pages[2] ? params.get("command") || params.get("node") : null;
    const title = t("智能体工作台", "Agent workspace");
    const crumbs = [{ label: title, to: host.base }, { label: page.label, to: page.to }, ...(detail ? [{ label: detail }] : [])];
    return (
      <>
        <DocumentTitle>{(detail || page.label) + " · Fleet"}</DocumentTitle>
        <Crumbs items={crumbs} />
        {host.panel && createPortal(<NavGroups groups={[{ items: pages.map(p => ({ ...p, active: p === page })) }]} />, host.panel)}
        {page === pages[0] ? <FleetOverview fleet={fleet} /> : page === pages[1] ? <Dashboard fleet={fleet} /> : page === pages[2] ? <FleetNodes fleet={fleet} /> : <FleetHistory kind={page === pages[3] ? "tasks" : "audit"} fleet={fleet} />}
      </>
    );
  },
  Home() {
    const { i18n } = useTranslation();
    const zh = i18n.language.startsWith("zh");
    const { data, error } = useQuery(fleet.agents("", 0, 1, 30_000), fleet.client);
    const summary = data?.summary;
    const failed = summary?.failed ?? 0;
    return (
      <HomeBody
        loading={!data}
        error={error}
        figures={[
          { label: zh ? "全部 Agent" : "Agents", value: summary?.total },
          { label: zh ? "在线" : "Online", value: summary?.online },
          { label: zh ? "异常" : "Failed", value: failed, tone: failed ? "bad" : undefined },
        ]}
        count={failed}
        done={zh ? "没有异常的 Agent" : "No failed agents"}
      >
        {failed > 0 && (
          <Todo icon={<CircleAlert />} tone="bad" title={zh ? "检查异常 Agent 的事件记录" : "Check the events of failed agents"}>
            {summary?.failedNames.join(zh ? "、" : ", ")}{failed > 3 && "…"}
          </Todo>
        )}
      </HomeBody>
    );
  },
} satisfies Module;
