import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { DataTable } from "@luminyra/console/data-table/data-table";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { GatewayStatus } from "@luminyra/console/gateway-status";
import { columns } from "@luminyra/console/lib/table";
import { Figure, Figures, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";

import { ServiceResponseError } from "@/lib/service-client";
import { type Api, polling } from "../operation";
import { audit, auditPath, cluster, devicePath, devices, drainEffect, type ClusterState } from "./control";
import { Configuration, type Ask } from "./editor";
import type { Status } from "./model";

const prefix = "/v1/admin/";
const key = ["operations", "pier"];
type Context = { api: Api; zh: boolean };

export function Cluster({ api, zh, writable, status }: Context & { writable: boolean; status: Status }) {
  const cache = useQueryClient();
  const [target, select] = useState("");
  const [action, ask] = useState<Parameters<Ask>[0]>();
  const q = useQuery({ queryKey: [...key, "cluster"], ...polling(false), queryFn: async () => cluster.parse(await api(prefix + "cluster")) });
  if (!q.data) return q.error ? <ErrorAlert error={q.error} /> : <Skeleton className="h-52 rounded-xl" />;
  const { nodes, releases } = q.data;
  const revision = releases[0].revision;
  const n = columns<ClusterState["nodes"][number]>();
  const cols = n.columns([
    n.accessor("node", { header: zh ? "节点" : "Node", cell: c => <div><strong>{c.getValue()}</strong><p className="text-xs text-muted-foreground">{c.row.original.version}</p></div> }),
    n.display({ id: "state", header: zh ? "状态与版本" : "Status and revision", cell: c => <GatewayStatus node={c.row.original} revision={revision} /> }),
    n.accessor("connections", { header: zh ? "连接" : "Connections" }),
    n.accessor("pending", { header: zh ? "认证中" : "Authenticating" }),
    n.accessor("requests", { header: zh ? "累计请求" : "Requests" }),
    n.accessor("seen_at", { header: zh ? "最后心跳" : "Last heartbeat", cell: c => <When value={c.getValue()} ago /> }),
    n.display({ id: "actions", header: zh ? "操作" : "Actions", cell: ({ row: { original: v } }) => {
      if (!writable) return "—";
      const label = v.draining ? (zh ? "恢复" : "Resume") : (zh ? "排空" : "Drain");
      return <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={!v.online} onClick={() => select(v.node)}>{zh ? "设备" : "Devices"}</Button>
        <Button size="sm" variant="outline" onClick={() => ask({
          action: "drain", body: { node: v.node, draining: !v.draining }, title: label + " " + v.node + "?", label,
          description: v.draining ? (zh ? "允许该节点接入新连接。" : "Allow new connections to this node.") : drainEffect(nodes, v.node, zh),
        })}>{label}</Button>
      </div>;
    } }),
  ]);
  return <div className="grid min-w-0 gap-5">
    {q.error && <ErrorAlert error={q.error} />}
    <Figures>
      <Figure label={zh ? "在线节点" : "Online nodes"} value={nodes.filter(v => v.online).length + " / " + nodes.length} />
      <Figure label={zh ? "已确认版本" : "Revision confirmed"} value={nodes.filter(v => v.online && !v.error && v.revision === revision).length + " / " + nodes.length} sub={"#" + revision} />
      <Figure label={zh ? "连接" : "Connections"} value={status.connections} />
      <Figure label={zh ? "认证中" : "Authenticating"} value={status.pending} />
    </Figures>
    <Section title={zh ? "集群节点" : "Cluster nodes"} flush
      description={(writable ? "" : zh ? "只读。 " : "Read only. ") + (zh ? "节点心跳确认版本和排空状态，箭头指向目标版本。每 30 秒刷新。" : "Heartbeats confirm revision and drain state. Arrows point to the target revision. Refreshes every 30 seconds.")}>
      <DataTable columns={cols} data={nodes} rowId={v => v.node} search={zh ? "搜索节点" : "Search nodes"} empty={zh ? "暂无节点心跳" : "No gateway heartbeats."} />
    </Section>
    {writable && target && <Devices key={target} api={api} zh={zh} node={target} ask={ask} close={() => select("")} />}
    <Configuration releases={releases} zh={zh} ask={writable ? ask : undefined} />
    {writable && <Audit api={api} zh={zh} />}
    {writable && action && <ConfirmDialog open onOpenChange={open => { if (!open) ask(undefined); }} title={action.title} description={action.description}
      confirmLabel={action.label} onDone={action.done} invalidates={[key]} onConfirm={async () => {
        try {
          const reply = await api(prefix + action.action, { method: "POST", body: action.body });
          if (action.action === "publish" || action.action === "rollback") z.object({ revision: z.int().positive() }).parse(reply);
          else z.object({ ok: z.literal(true) }).parse(reply);
        } catch (error) {
          if (error instanceof ServiceResponseError && error.status === 409) {
            void cache.invalidateQueries({ queryKey: key });
            throw new Error(zh ? "版本或连接已变更，请关闭确认框后重新检查。" : "The revision or connection changed. Close this dialog and review the current state.");
          }
          throw error;
        }
      }}>{action.diff}</ConfirmDialog>}
  </div>;
}

function Devices({ api, zh, node, ask, close }: Context & { node: string; ask: Ask; close: () => void }) {
  const [offset, page] = useState(0);
  const q = useQuery({ queryKey: [...key, "devices", node, offset], ...polling(false), gcTime: 0,
    queryFn: async () => devices.parse(await api(devicePath(node, offset))) });
  const d = columns<z.infer<typeof devices>["devices"][number]>();
  const cols = d.columns([
    d.accessor("user", { header: zh ? "用户" : "User" }), d.accessor("device", { header: zh ? "设备" : "Device" }),
    d.accessor("transport", { header: zh ? "协议" : "Transport" }), d.accessor("platform", { header: zh ? "平台" : "Platform" }),
    d.display({ id: "actions", header: zh ? "操作" : "Actions", cell: ({ row: { original: { user, device, connection } } }) =>
      <Button variant="outline" size="sm" onClick={() => ask({
        action: "kick", body: { node, user, device, connection }, title: zh ? "断开此连接？" : "Disconnect this connection?",
        description: [node, user, device].join(" · "), label: zh ? "断开" : "Disconnect",
      })}>{zh ? "断开" : "Disconnect"}</Button> }),
  ]);
  return <Section title={(zh ? "设备 · " : "Devices · ") + node} flush action={<>
    <span className="text-sm">{offset + (q.data?.devices.length ? 1 : 0)}–{offset + (q.data?.devices.length ?? 0)} / {q.data?.total ?? "—"}</span>
    <Button size="sm" variant="outline" disabled={!offset} onClick={() => page(offset - 100)}>{zh ? "上一页" : "Previous"}</Button>
    <Button size="sm" variant="outline" disabled={offset + 100 >= (q.data?.total ?? 0)} onClick={() => page(offset + 100)}>{zh ? "下一页" : "Next"}</Button>
    <Button size="sm" variant="outline" onClick={close}>{zh ? "关闭" : "Close"}</Button>
  </>}>
    {q.error ? <ErrorAlert error={q.error} /> : <DataTable columns={cols} data={q.data?.devices ?? []} pageSize={100} loading={q.isPending}
      rowId={v => JSON.stringify([v.user, v.device, v.connection])} empty={zh ? "本页没有设备" : "No devices on this page."} />}
  </Section>;
}

function Audit({ api, zh }: Context) {
  const q = useInfiniteQuery({ queryKey: [...key, "audit"], gcTime: 0, ...polling(false), initialPageParam: 0,
    queryFn: async ({ pageParam }) => audit.parse(await api(auditPath(pageParam))), getNextPageParam: last => last.next || undefined });
  const events = q.data?.pages.flatMap(page => page.events) ?? [];
  const a = columns<z.infer<typeof audit>["events"][number]>();
  const cols = a.columns([
    a.accessor("at", { header: zh ? "时间" : "When", cell: c => <When value={c.getValue()} /> }),
    a.accessor("actor", { header: zh ? "操作人" : "Operator" }),
    a.accessor("action", { header: zh ? "操作" : "Action" }),
    a.accessor(v => [v.node, v.user, v.device, v.revision && "#" + v.revision].filter(Boolean).join(" · "), { id: "target", header: zh ? "目标" : "Target" }),
    a.accessor("result", { header: zh ? "结果" : "Result" }),
  ]);
  return <Section title={zh ? "操作审计" : "Operation audit"} flush
    description={q.hasNextPage && (zh ? "已读取最近 " + events.length + " 条。搜索只涵盖已读取的记录。" : "The latest " + events.length + " events are loaded. Search covers only these.")}
    action={q.hasNextPage && <Button size="sm" variant="outline" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{zh ? "读取更早的记录" : "Load older"}</Button>}>
    {q.error && <ErrorAlert error={q.error} />}
    {(q.data || !q.error) && <DataTable columns={cols} rowId={v => JSON.stringify(v)} data={events} loading={q.isPending} search={zh ? "搜索操作" : "Search operations"} empty={zh ? "暂无操作" : "No events."} />}
  </Section>;
}
