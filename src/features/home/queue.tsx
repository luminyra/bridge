import type { TodoProps } from "@luminyra/console/overview";
import { CircleAlert, Clock3 } from "lucide-react";
import { createPortal } from "react-dom";

export type QueueFilter = "allItems" | "alertItem" | "pendingItem";
export interface QueueTargets {
  alert: HTMLUListElement | null;
  pending: HTMLUListElement | null;
}

export function queueRow(item: TodoProps, targets: QueueTargets, source: string, code: string, scope: string, alert: string, pending: string, showCode: boolean) {
  const bad = item.tone === "bad";
  const target = bad ? targets.alert : targets.pending;
  if (!target) return null;
  const Mark = bad ? CircleAlert : Clock3;
  return createPortal(
    <li className="deck-queue-row" data-service={code}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={bad ? "deck-tag deck-tag-alert" : "deck-tag deck-tag-pending"}>
          <Mark aria-hidden />
          {bad ? alert : pending}
        </span>
        <div className="min-w-0">
          <p className="font-medium text-pretty">{item.title}</p>
          <div className="mt-0.5 text-xs leading-relaxed text-pretty text-muted-foreground">{item.children}</div>
        </div>
      </div>
      <div className="deck-row-source">
        {source}{showCode && <> <code>{code}</code></>}
      </div>
      <div className="deck-row-scope">{scope}</div>
      <div className="deck-row-action">{item.action}</div>
    </li>,
    target,
  );
}
