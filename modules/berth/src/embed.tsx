import { DocumentTitle } from "@luminyra/console/console";
import { Crumbs } from "@luminyra/console/crumbs";
import { HomeBody, type Module, useHost } from "@luminyra/console/embed";
import { Todo } from "@luminyra/console/overview";
import { NavGroups } from "@luminyra/console/sidebar";
import { useIsFetching } from "@tanstack/react-query";
import { Boxes, PackageCheck, ShieldCheck, RefreshCw, ScrollText, SlidersHorizontal, Library, ClipboardCheck, ServerCog, Inbox, BadgeCheck, Store, Flag, Settings2, Upload } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@luminyra/console/ui/button";
import { Berth, type Identity, type ApprovalPage, type AppSubmission, type Install, type Plugin, type Report } from "./api";
import { Context, State, useAction, useRead, useText, muted, row } from "./shared";
import { Catalog } from "./catalog";
import { Approvals, Audit, Policies, Reviews, Sources } from "./operations";
import { Hosted } from "./hosted";
import { Listed, Official, Publishers, Reports, Settings } from "./market";
import { Submissions } from "./submissions";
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
  // An operator of the console's own app manages appId but is no user of it, and
  // so has no installs or calls there: those pages are the app's users'.
  const outside = !!me?.consoleApp;
  const pages = [
    ...(outside ? [] : [{ slug: "", icon: Boxes, label: t("插件市场", "Marketplace") },
    { slug: "installs", icon: PackageCheck, label: t("已安装", "Installed") }]),
    ...(!outside || me?.admin ? [{ slug: "approvals", icon: ShieldCheck, label: t("调用审批", "Approvals") }] : []),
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
          { slug: "submissions", icon: Inbox, label: t("投稿审核", "Submissions"), content: true },
          { slug: "publishers", icon: BadgeCheck, label: t("提供方", "Publishers"), content: true },
          { slug: "listed", icon: Store, label: t("已上架", "Listed"), content: true },
          { slug: "reports", icon: Flag, label: t("举报", "Reports"), content: true },
          { slug: "market", icon: Settings2, label: t("市场设置", "Market settings"), content: true },
          { slug: "official", icon: Upload, label: t("发布官方", "Publish official"), content: true },
        ]
      : []),
  ].map((p) => ({ content: false, ...p, to: host.base + (p.slug ? "/" + p.slug : "") }));
  const page = pages.find((p) => p.to === path.replace(/\/$/, "")) ?? pages.find((p) => outside && p.slug === "submissions") ?? pages[0];
  const title = page?.label ?? t("插件", "Berth");
  // The app's own content plugins stand apart from the platform's.
  const groups = [
    { items: pages.filter((p) => !p.content) },
    { title: t("内容插件", "Content plugins"), items: pages.filter((p) => p.content) },
  ].filter((g) => g.items.length).map((g) => ({ ...g, items: g.items.map((p) => ({ ...p, active: page === p })) }));
  return (
    <>
      <DocumentTitle>{title}</DocumentTitle>
      <Crumbs items={[{ label: t("插件", "Berth") }, { label: title }]} />
      {host.panel && createPortal(<NavGroups groups={groups} />, host.panel)}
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
        {identity.isPending || !page ? null : page.slug === "approvals" ? (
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
        ) : page.slug === "submissions" ? (
          <Submissions search={search} />
        ) : page.slug === "publishers" ? (
          <Publishers />
        ) : page.slug === "listed" ? (
          <Listed />
        ) : page.slug === "reports" ? (
          <Reports />
        ) : page.slug === "market" ? (
          <Settings />
        ) : page.slug === "official" ? (
          <Official />
        ) : (
          <Catalog key={page.slug} me={me} installed={page.slug === "installs"} />
        )}
      </div>
    </>
  );
}
function Home() {
  const identity = useRead<Identity>("console/me");
  if (identity.data?.consoleApp) return <MarketHome admin={identity.data.admin} />;
  if (identity.isPending) return <HomeBody loading figures={[]} count={0} done="" />;
  return <UserHome />;
}
// MarketHome is what waits for an operator of the console's own app.
function MarketHome({ admin }: { admin: boolean }) {
  const t = useText(), off = { enabled: admin };
  const submissions = useRead<{ submissions?: AppSubmission[]; nextPageToken?: string }>("console/app/submissions?review=REVIEW_PENDING", off),
    reports = useRead<{ reports?: Report[]; nextPageToken?: string }>("console/app/reports?state=REPORT_STATE_OPEN", off);
  const waiting = submissions.data?.submissions ?? [], open = reports.data?.reports ?? [];
  const count = (n: number, more?: string) => (more ? n + "+" : n);
  return (
    <HomeBody
      loading={admin && (submissions.isPending || reports.isPending)}
      error={submissions.error || reports.error}
      figures={[
        { label: t("待审核投稿", "Submissions to review"), value: count(waiting.length, submissions.data?.nextPageToken) },
        { label: t("待处理举报", "Open reports"), value: count(open.length, reports.data?.nextPageToken) },
      ]}
      count={waiting.length + open.length}
      done={t("暂无待审核投稿和举报", "Nothing to review")}
    >
      {!!waiting.length && <Todo icon={<Inbox />} title={t("审核投稿", "Review submissions")}>{waiting.slice(0, 3).map((s) => s.plugin.name).join(", ")}</Todo>}
      {!!open.length && <Todo icon={<Flag />} title={t("处理举报", "Settle reports")}>{open.slice(0, 3).map((r) => r.pluginName).join(", ")}</Todo>}
    </HomeBody>
  );
}
function UserHome() {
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
