import { useTranslation } from "react-i18next";

import { StatusPill } from "./cells";

// Drain is desired state. Only the node heartbeat confirms admission has stopped.
export type Gateway = {
  online: boolean;
  revision: number;
  draining: boolean;
  applied_drain: boolean;
  error: boolean | string;
  ready?: boolean;
};

export function GatewayStatus({ node, revision }: { node: Gateway; revision: number }) {
  const zh = useTranslation().i18n.language.startsWith("zh");
  const pending = node.draining !== node.applied_drain;
  return <div className="flex flex-wrap gap-1.5">
    {!node.online ? <StatusPill tone="off">{zh ? "离线" : "Offline"}</StatusPill>
      : pending ? <StatusPill tone="warn">{node.draining ? (zh ? "等待排空确认" : "Drain pending") : (zh ? "等待恢复确认" : "Resume pending")}</StatusPill>
      : node.applied_drain ? <StatusPill tone="warn">{zh ? "停止接入" : "Draining"}</StatusPill>
      : node.ready === false ? <StatusPill tone="warn">{zh ? "未就绪" : "Not ready"}</StatusPill>
      : <StatusPill tone="ok">{zh ? "在线" : "Online"}</StatusPill>}
    {node.error && <StatusPill tone="bad">{typeof node.error === "string" ? node.error : (zh ? "应用失败" : "Apply failed")}</StatusPill>}
    <StatusPill tone={!node.online ? "off" : node.revision === revision && !node.error ? "info" : "warn"}>
      {node.revision === revision ? "#" + revision : "#" + node.revision + " → #" + revision}
    </StatusPill>
  </div>;
}
