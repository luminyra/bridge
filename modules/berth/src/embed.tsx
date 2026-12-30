import { DocumentTitle } from "@luminyra/console/console";
import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Module, useHost } from "@luminyra/console/embed";
import { Todo } from "@luminyra/console/overview";
import { NavGroups } from "@luminyra/console/sidebar";
import { useIsFetching } from "@tanstack/react-query";
import { Boxes, PackageCheck, ShieldCheck, RefreshCw, ScrollText, SlidersHorizontal, Library, ClipboardCheck, ServerCog } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@luminyra/console/ui/button";
import { Berth, type Identity, type ApprovalPage, type Install, type Plugin } from "./api";
import { Context, State, useAction, useRead, useText, muted, row } from "./shared";
import { Catalog } from "./catalog";
import { Approvals, Audit, Policies, Reviews, Sources } from "./operations";
import { Hosted } from "./hosted";
import { finishSignIn, keepReturn, takeReturn } from "./sign-in";

let api: Berth;
function View() {
  const host = useHost()!,
    t = useText();
  const path = useSyncExternalStore(host.history.subscribe, () => host.history.location.pathname);
  const search = useSyncExternalStore(host.history.subscribe, () => host.history.location.search);
  const identity = useRead<Identity>("console/me"),
    me = identity.data;
  const busy = useIsFetching({}, api.client);
  const { run, feedback } = useAction();
  useEffect(() => {
    const back = takeReturn();
    if (back) void run(() => finishSignIn(api, back, t("授权未完成，请重试。", "The sign-in did not complete. Try again.")), t("已授权", "Connected"));
  }, []);
  const pages = [
    { slug: "", icon: Boxes, label: t("插件市场", "Marketplace") },
    { slug: "installs", icon: PackageCheck, label: t("已安装", "Installed") },
    { slug: "approvals", icon: ShieldCheck, label: t("调用审批", "Approvals") },
    ...(me?.operator
      ? [
          { slug: "sources", icon: Library, label: t("插件源", "Sources") },
          { slug: "reviews", icon: ClipboardCheck, label: t("版本审核", "Reviews") },
          { slug: "hosted", icon: ServerCog, label: t("运行环境", "Hosted runtime") },
        ]
      : []),
    ...(me?.admin
      ? [
          { slug: "policies", icon: SlidersHorizontal, label: t("应用策略", "App policies") },
          { slug: "audit", icon: ScrollText, label: t("审计日志", "Audit log") },
        ]
      : []),
  ].map((p) => ({ ...p, to: host.base + (p.slug ? "/" + p.slug : "") }));
  const page = pages.find((p) => p.to === path.replace(/\/$/, "")) ?? pages[0];
  const title = page.label;
  return (
    <>
      <DocumentTitle>{title}</DocumentTitle>
      <Crumbs items={[{ label: t("插件", "Berth") }, { label: title }]} />
      {host.panel && createPortal(<NavGroups groups={[{ items: pages.map((p) => ({ ...p, active: page === p })) }]} />, host.panel)}
      <div className="grid min-w-0 gap-5 text-sm">
        <header className={row}>
          <h1 className="text-xl font-semibold sm:text-2xl">{title}</h1>
          <span className={muted}>{me?.appId}</span>
          <Button className="ml-auto" variant="outline" size="sm" onClick={() => void api.refresh()}>
            <RefreshCw className={busy ? "animate-spin" : ""} />
            {t("刷新", "Refresh")}
          </Button>
        </header>
        {feedback}
        <State query={identity} />
        {page.slug === "approvals" ? (
          <Approvals key={search} me={me} search={search} />
        ) : page.slug === "sources" ? (
          <Sources />
        ) : page.slug === "reviews" ? (
          <Reviews />
        ) : page.slug === "policies" ? (
          <Policies />
        ) : page.slug === "audit" ? (
          <Audit />
        ) : page.slug === "hosted" ? (
          <Hosted />
        ) : (
          <Catalog key={page.slug} me={me} installed={page.slug === "installs"} />
        )}
      </div>
    </>
  );
}
function Home() {
  const t = useText(),
    plugins = useRead<{ plugins?: Plugin[] }>("plugins"),
    installs = useRead<{ installs?: Install[] }>("installs"),
    approvals = useRead<ApprovalPage>("approvals?limit=100");
  const pending = approvals.data?.approvals ?? [];
  return (
    <HomeBody
      loading={[plugins, installs, approvals].some((q) => q.isPending)}
      error={plugins.error || installs.error || approvals.error}
      figures={[
        { label: t("可安装", "Available"), value: plugins.data?.plugins?.length ?? 0 },
        { label: t("已安装", "Installed"), value: installs.data?.installs?.length ?? 0 },
        { label: t("待审批", "Pending"), value: approvals.data?.nextCursor || (!approvals.data?.paginationSupported && pending.length >= 100) ? pending.length + "+" : pending.length },
      ]}
      count={pending.length}
      done={t("暂无待审批调用", "No pending calls")}
    >
      {!!pending.length && (
        <Todo icon={<ShieldCheck />} title={t("检查工具调用", "Review tool calls")}>
          {pending
            .slice(0, 3)
            .map((a) => a.pluginId + " · " + a.tool)
            .join(", ")}
        </Todo>
      )}
    </HomeBody>
  );
}
export default {
  name: "berth",
  async connect(connection) {
    api = new Berth(connection);
    keepReturn();
  },
  refresh: () => api.refresh(),
  View: () => (
    <Context value={api}>
      <View />
    </Context>
  ),
  Home: () => (
    <Context value={api}>
      <Home />
    </Context>
  ),
} satisfies Module;
