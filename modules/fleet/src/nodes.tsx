import { useText } from "./text";
import { Server } from "lucide-react";
import type { WorkerNode } from "./api";

export function Nodes({ nodes }: { nodes: WorkerNode[] }) {
  const t = useText();
  const online = nodes.filter((n) => n.online);
  const available = online.reduce((sum, n) => sum + Math.max(0, n.capacity - n.active), 0);
  return (
    <details className="min-w-0 rounded-xl border bg-card" open={nodes.length <= 4}>
      <summary className="cursor-pointer px-4 py-3 sm:px-5">
        <Server className="mr-2 inline size-4" aria-hidden="true" />
        <strong className="font-medium">{t("远程节点", "Remote workers")}</strong>
        <span className="ml-3 text-xs text-muted-foreground tabular-nums">
          {online.length} / {nodes.length} {t("在线", "Online")} · {available} {t("个空闲名额", "free slots")}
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
              <span className={n.online ? "shrink-0 text-success" : "shrink-0 text-muted-foreground"}>{n.online ? t("在线", "Online") : t("离线", "Offline")}</span>
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              <span>{t("负载", "Load")} {n.online ? n.active + " / " + n.capacity : "—"}</span>
              {n.online && n.capacity > 0 && (
                <meter aria-label={n.id + t(" 运行数", " active agents")} className="w-14 max-w-full" value={n.active} min={0} max={n.capacity} />
              )}
            </div>
            <span>{t("模型", "Model")} · {n.models?.join(t("、", ", ")) || "—"}</span>
            <span>{t("沙箱模板", "Sandbox templates")} · {n.templates?.join(t("、", ", ")) || "—"}</span>
            <span className="col-span-2 text-muted-foreground tabular-nums lg:col-auto">
              {t("上次心跳", "Last heartbeat")}{" "}
              {n.lastSeen && !n.lastSeen.startsWith("0001-") ? new Date(n.lastSeen).toLocaleString(document.documentElement.lang, { hour12: false }) : "—"}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
