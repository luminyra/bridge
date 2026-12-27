import { Server } from "lucide-react";
import type { WorkerNode } from "./api";

export function Nodes({ nodes }: { nodes: WorkerNode[] }) {
  const online = nodes.filter((n) => n.online);
  const available = online.reduce((sum, n) => sum + Math.max(0, n.capacity - n.active), 0);
  return (
    <details className="min-w-0 rounded-xl border bg-card" open={nodes.length <= 4}>
      <summary className="cursor-pointer px-4 py-3 sm:px-5">
        <Server className="mr-2 inline size-4" aria-hidden="true" />
        <strong className="font-medium">远程节点</strong>
        <span className="ml-3 text-xs text-muted-foreground tabular-nums">
          {online.length} / {nodes.length} 在线 · {available} 个空闲名额
        </span>
      </summary>
      <ul className="max-h-64 divide-y overflow-y-auto border-t">
        {nodes.map((n) => (
          <li
            key={n.id}
            className="grid min-w-0 grid-cols-2 items-center gap-x-4 gap-y-1 px-4 py-3 text-xs wrap-anywhere sm:px-5 lg:grid-cols-[1fr_1fr_1.6fr_1.6fr_auto]"
          >
            <div className="flex items-center gap-2">
              <strong className="text-sm font-medium">{n.id}</strong>
              <span className={n.online ? "shrink-0 text-success" : "shrink-0 text-muted-foreground"}>{n.online ? "在线" : "离线"}</span>
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              <span>负载 {n.online ? n.active + " / " + n.capacity : "—"}</span>
              {n.online && n.capacity > 0 && (
                <meter aria-label={n.id + " 运行数"} className="w-14 max-w-full" value={n.active} min={0} max={n.capacity} />
              )}
            </div>
            <span>模型 · {n.models?.join("、") || "—"}</span>
            <span>沙箱模板 · {n.templates?.join("、") || "—"}</span>
            <span className="col-span-2 text-muted-foreground tabular-nums lg:col-auto">
              上次心跳{" "}
              {n.lastSeen && !n.lastSeen.startsWith("0001-") ? new Date(n.lastSeen).toLocaleString("zh-CN", { hour12: false }) : "—"}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
