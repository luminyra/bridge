import { StatusPill } from "@luminyra/console/cells";
import { DataTable } from "@luminyra/console/data-table/data-table";
import { HomeBody } from "@luminyra/console/embed";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { time } from "@luminyra/console/lib/format";
import { columns } from "@luminyra/console/lib/table";
import { moreLink, Todo } from "@luminyra/console/overview";
import { Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { lazy, Suspense, type ReactNode } from "react";

import { type Api, operationFrame, polling } from "../operation";
import { Cluster } from "./cluster";
import { parseStatus, type ServiceRoute, type Status } from "./model";

const statusPath = "/v1/admin/status";
const ConnectionDonut = lazy(async () => ({ default: (await import("@luminyra/console/charts/donut")).Donut }));
function useStatus(api: Api, summary: boolean, zh: boolean) {
  return useQuery({ queryKey: ["operations", "pier"], ...polling(summary), queryFn: async () => {
    const data = parseStatus(await api(statusPath));
    if (!data) throw new Error(zh ? "无法识别长连接网关状态响应，请检查服务版本。" : "Pier returned an invalid status response. Check the service version.");
    return data;
  } });
}

function issues(d: Status, zh: boolean) {
  return [!d.live && (zh ? "节点未报告存活" : "Node is not live"), !d.ready && (zh ? "节点尚未就绪" : "Node is not ready"), !d.nats_connected && (zh ? "NATS 已断开" : "NATS disconnected")].filter((v): v is string => !!v);
}

export const pier = operationFrame("pier", {
  Home({ api, zh }) {
    const q = useStatus(api, true, zh), d = q.data;
    const alerts = d ? issues(d, zh) : [];
    return <HomeBody loading={q.isPending} error={q.error} count={alerts.length} warning={alerts.length > 0}
      figures={d ? [
        { label: zh ? (d.control ? "控制面就绪" : "节点就绪") : "Readiness", value: d.ready ? (zh ? "就绪" : "Ready") : (zh ? "未就绪" : "Not ready"), tone: d.ready ? undefined : "warn" },
        { label: zh ? "已接入连接" : "Connections", value: d.connections },
        { label: zh ? "服务路由" : "Service routes", value: d.routes.length },
      ] : []} done={d ? d.node + " · " + (d.nats_connected ? (zh ? "NATS 已连接" : "NATS connected") : (zh ? "NATS 已断开" : "NATS disconnected")) : ""}>
      {alerts.map(message => <Todo key={message} icon={<CircleAlert />} tone="bad" title={message} action={<Link to={"/pier" as "/"} className={moreLink}>{zh ? "查看节点" : "View node"}</Link>}>{d?.node}</Todo>)}
    </HomeBody>;
  },
  View({ api, zh }) {
    const q = useStatus(api, false, zh);
    const problem = q.error && <div className="grid justify-items-start gap-3"><ErrorAlert error={q.error} /><Button variant="outline" size="sm" disabled={q.isFetching} onClick={() => void q.refetch()}>{zh ? "重试" : "Try again"}</Button></div>;
    // The state of a single node is not shown once it cannot be read. The
    // cluster stays, with the configuration that someone may be editing in it.
    if (problem && !q.data?.control) return problem;
    if (!q.data) return <Skeleton role="status" aria-label={zh ? "正在读取节点状态" : "Loading node status"} className="h-48 rounded-xl" />;
    if (q.data.control) return <div className="grid min-w-0 gap-5">{problem}<Cluster key={String(q.data.can_write === true)} api={api} zh={zh} writable={q.data.can_write === true} status={q.data} /></div>;
    return <Snapshot data={q.data} zh={zh} readAt={q.dataUpdatedAt} />;
  },
});

function Fact({ title, children }: { title: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{title}</dt><dd className="mt-1 break-words font-medium [overflow-wrap:anywhere]">{children}</dd></div>;
}

function Snapshot({ data: d, zh, readAt }: { data: Status; zh: boolean; readAt: number }) {
  const a = d.admission;
  const received = new Date(readAt).toISOString();
  const format = (v: number) => v.toLocaleString(zh ? "zh-CN" : "en-US");
  return <div className="grid min-w-0 gap-5">
    <Section title={zh ? "网关节点" : "Gateway node"} description={zh ? "以下状态与连接数均来自当前响应的单个节点。" : "Status and connection counts describe the single node that answered."}
      action={<span className="text-xs text-muted-foreground">{zh ? "读取于 " : "Read at "}<time dateTime={received}>{time(received)}</time></span>}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 text-sm lg:grid-cols-3">
        <Fact title={zh ? "节点标识" : "Node ID"}><code>{d.node}</code></Fact>
        <Fact title={zh ? "版本" : "Version"}>{d.version || (zh ? "未提供" : "Not reported")}</Fact>
        <Fact title={zh ? "存活状态" : "Liveness"}><StatusPill tone={d.live ? "ok" : "bad"}>{d.live ? (zh ? "存活" : "Live") : (zh ? "未存活" : "Not live")}</StatusPill></Fact>
        <Fact title={zh ? "就绪状态" : "Readiness"}><StatusPill tone={d.ready ? "ok" : "warn"}>{d.ready ? (zh ? "就绪" : "Ready") : (zh ? "未就绪" : "Not ready")}</StatusPill></Fact>
        <Fact title={zh ? "NATS 连接" : "NATS connection"}><StatusPill tone={d.nats_connected ? "ok" : "bad"}>{d.nats_connected ? (zh ? "已连接" : "Connected") : (zh ? "已断开" : "Disconnected")}</StatusPill></Fact>
        <Fact title={zh ? "转发身份签名" : "Forwarded identity signing"}><StatusPill tone={d.identity_signing ? "info" : "off"}>{d.identity_signing ? (zh ? "已启用" : "Enabled") : (zh ? "未启用" : "Off")}</StatusPill></Fact>
      </dl>
    </Section>
    <div className="grid items-stretch gap-5 lg:grid-cols-2">
      <Section title={zh ? "连接" : "Connections"} description={zh ? "当前接入网关及正在进行认证的连接数。" : "Connections admitted by the gateway and connections still authenticating."}>
        <Suspense fallback={<Skeleton className="h-40" />}><ConnectionDonut format={format} total={zh ? "当前连接" : "Current connections"} empty={zh ? "当前没有已接入或认证中的连接。" : "No admitted or authenticating connections."} slices={[
          { key: "admitted", label: zh ? "已接入连接" : "Admitted connections", value: d.connections, color: "var(--chart-1)" },
          { key: "pending", label: zh ? "认证中" : "Authenticating", value: d.pending, color: "var(--chart-2)" },
        ]} /></Suspense>
      </Section>
      <Section title={zh ? "准入占用" : "Admission usage"} description={zh ? "当前占用准入名额的数量。来源包含单独计数的网络前缀。" : "Current admission reservations. Source counts include separately tracked network prefixes."}>
        <dl className="grid grid-cols-2 gap-4 text-lg tabular-nums sm:grid-cols-4"><Fact title={zh ? "名额总占用" : "Slots in use"}>{format(a.total)}</Fact><Fact title={zh ? "等待登录" : "Awaiting sign-in"}>{format(a.waiting)}</Fact><Fact title={zh ? "来源及网络" : "Sources & networks"}>{format(a.sources)}</Fact><Fact title={zh ? "账户" : "Accounts"}>{format(a.users)}</Fact></dl>
      </Section>
    </div>
    <Routes rows={d.routes} zh={zh} />
  </div>;
}

function Routes({ rows, zh }: { rows: ServiceRoute[]; zh: boolean }) {
  const col = columns<ServiceRoute>();
  const cols = col.columns([
    col.accessor("name", { header: zh ? "服务名称" : "Service name", meta: { className: "min-w-0" }, cell: ({ getValue }) => <strong className="break-words font-medium [overflow-wrap:anywhere]">{getValue()}</strong> }),
    col.accessor(row => String(row.id), { id: "id", header: zh ? "服务标识" : "Service ID", cell: ({ getValue }) => <code>{getValue()}</code> }),
    col.accessor("subject", { header: zh ? "NATS 主题" : "NATS subject", cell: ({ getValue }) => <code className="break-all">{getValue()}</code> }),
  ]);
  return <Section title={zh ? "服务路由" : "Service routes"} description={zh ? "服务标识对应命令的高 16 位。主题不包含全局 RPC 前缀。" : "The service ID is the high 16 bits of a command. Subjects exclude the global RPC prefix."}
    action={<span className="text-xs text-muted-foreground">{zh ? "已配置 " + rows.length + " 条" : rows.length + " configured"}</span>} flush>
    <DataTable columns={cols} rowId={row => String(row.id)} data={rows} pageSize={10} search={zh ? "搜索名称、标识或 NATS 主题" : "Search name, ID or NATS subject"} empty={zh ? "该节点没有配置服务路由。" : "No service routes are configured on this node."} />
  </Section>;
}
