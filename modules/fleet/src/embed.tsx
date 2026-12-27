import { DocumentTitle } from "@luminyra/console/console";
import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Module, useHost } from "@luminyra/console/embed";
import { Todo } from "@luminyra/console/overview";
import { NavGroups } from "@luminyra/console/sidebar";
import { useQuery } from "@tanstack/react-query";
import { Bot, CircleAlert } from "lucide-react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Fleet } from "./api";
import { Dashboard } from "./dashboard";

let fleet: Fleet;
export default {
  name: "fleet",
  async connect(connection) {
    fleet = new Fleet(connection);
  },
  refresh: () => fleet.refresh(),
  View() {
    const host = useHost();
    const title = useTranslation().i18n.language.startsWith("zh") ? "Agent 管理" : "Manage agents";
    return (
      <>
        <DocumentTitle>{title}</DocumentTitle>
        <Crumbs items={[{ label: "Fleet" }, { label: title }]} />
        {host?.panel && createPortal(<NavGroups groups={[{ items: [{ to: host.base, icon: Bot, label: title, active: true }] }]} />, host.panel)}
        <Dashboard fleet={fleet} />
      </>
    );
  },
  Home() {
    const { i18n } = useTranslation();
    const zh = i18n.language.startsWith("zh");
    const { data, error } = useQuery(fleet.agents(30_000), fleet.client);
    const failed = data?.filter((a) => a.status === "failed") ?? [];
    return (
      <HomeBody
        loading={!data}
        error={error}
        figures={[
          { label: zh ? "全部 Agent" : "Agents", value: data?.length },
          { label: zh ? "在线" : "Online", value: data?.filter((a) => a.pid > 0).length },
          { label: zh ? "异常" : "Failed", value: failed.length, tone: failed.length ? "bad" : undefined },
        ]}
        count={failed.length}
        done={zh ? "没有异常的 Agent" : "No failed agents"}
      >
        {failed.length > 0 && (
          <Todo icon={<CircleAlert />} tone="bad" title={zh ? "检查异常 Agent 的事件记录" : "Check the events of failed agents"}>
            {failed.slice(0, 3).map((a) => a.name).join(zh ? "、" : ", ")}{failed.length > 3 && "…"}
          </Todo>
        )}
      </HomeBody>
    );
  },
} satisfies Module;
