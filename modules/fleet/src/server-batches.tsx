import { ErrorAlert } from "@luminyra/console/error-alert";
import { Button } from "@luminyra/console/ui/button";
import { Disclosure } from "@luminyra/console/ui/disclosure";
import { When } from "@luminyra/console/when";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Agent, Fleet } from "./api";
import { BatchControls } from "./batch-controls";
import { useText } from "./text";

const states = {
  queued: ["排队中", "Queued"], running: ["派发中", "Dispatching"], canceling: ["正在取消", "Canceling"],
  canceled: ["已取消", "Canceled"], completed: ["派发完成", "Finished"], interrupted: ["已中断", "Interrupted"],
  storage_error: ["结果保存失败", "Result not saved"],
} as const;
const reasons = {
  no_worker: ["没有可用节点或容量", "No eligible worker or capacity"],
  conflict: ["状态或配置已变化", "State or configuration changed"],
  not_found: ["智能体不存在", "Agent missing"],
  unavailable: ["目录不可用", "Catalog unavailable"],
  failed: ["命令失败，请查看审计记录", "Command failed. Check the audit log."],
} as const;
type Action = "start" | "stop";
type Batch = {
  id: string; action: Action; status: keyof typeof states; createdAt: string; assignedNode?: string;
  total: number; running: number; succeeded: number; failed: number; retryOf?: string;
};
type Preview = { action: Action; token: string; total: number; expiresAt: string };
type Selection = { retryOf: string } | { action: Action; ids?: string[]; all?: boolean; assignedNode?: string; q?: string; status?: string };
type Failure = { agentId: string; code: keyof typeof reasons };
const active = (b: Batch) => ["queued", "running", "canceling"].includes(b.status);
const path = (id: string) => "batches/" + encodeURIComponent(id);

function Failures({ fleet, batch }: { fleet: Fleet; batch: Batch }) {
  const t = useText();
  const [offset, setOffset] = useState(0);
  const list = useQuery({
    queryKey: ["batch", batch.id, offset, batch.failed],
    queryFn: ({ signal }) => fleet.request<{ failures: Failure[] }>(path(batch.id) + "?limit=20&offset=" + offset, "GET", undefined, signal),
  }, fleet.client);
  return <div className="space-y-2">
    {list.error && <ErrorAlert error={list.error} />}
    {list.isPending && <p>{t("正在读取失败项…", "Loading failures…")}</p>}
    {list.data?.failures.map(f => {
      const [zh, en] = reasons[f.code] ?? reasons.failed;
      return <p key={f.agentId} className="break-all">{f.agentId} · {t(zh, en)}</p>;
    })}
    {batch.failed > 20 && <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" disabled={!offset} onClick={() => setOffset(offset - 20)}>{t("上一页失败项", "Previous failures")}</Button>
      {offset + 1}–{Math.min(offset + 20, batch.failed)} / {batch.failed}
      <Button size="sm" variant="outline" disabled={offset + 20 >= batch.failed} onClick={() => setOffset(offset + 20)}>{t("下一页失败项", "Next failures")}</Button>
    </div>}
  </div>;
}

function BatchRow({ fleet, batch: b, busy, disabled, cancel, retry }: {
  fleet: Fleet; batch: Batch; busy: boolean; disabled: boolean; cancel: () => void; retry: () => void;
}) {
  const t = useText();
  const [expanded, expand] = useState(false);
  const done = b.succeeded + b.failed;
  const state = states[b.status];
  return <div className="space-y-2 border-t px-4 py-3 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <strong>{b.action === "start" ? t("批量启动", "Batch start") : t("批量停止", "Batch stop")}</strong>
      {b.assignedNode && <span className="break-all">{b.assignedNode}</span>}
      <span>{state ? t(state[0], state[1]) : b.status}</span>
      <When value={b.createdAt} />
    </div>
    <p role="status">{t("已处理", "Processed")} {done}/{b.total} · {t("成功", "Succeeded")} {b.succeeded} · {t("失败", "Failed")} {b.failed}
      {active(b) && " · " + t("执行中", "In flight") + " " + b.running}
      {!active(b) && done < b.total && " · " + (b.status === "canceled" ? t("未派发", "Not dispatched") : t("未确认", "Unconfirmed")) + " " + (b.total - done)}</p>
    {active(b) && <progress className="block w-full accent-primary" value={done} max={b.total} aria-label={t("命令进度", "Command progress")} />}
    {b.status === "interrupted" && <p>{t("仅显示最后保存的结果，中断命令不会自动重放。", "Last saved results only. Interrupted commands are not replayed.")}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <span className="break-all text-xs text-muted-foreground">{b.id}{b.retryOf && " ← " + b.retryOf}</span>
      {active(b) && b.status !== "canceling" && <Button size="sm" variant="outline" disabled={disabled || busy} onClick={cancel}>{t("停止后续派发", "Stop dispatching")}</Button>}
      {b.failed > 0 && <Button size="sm" variant="outline" aria-expanded={expanded} onClick={() => expand(!expanded)}>{expanded ? t("收起失败项", "Hide failures") : t("查看失败项", "View failures")}</Button>}
      {b.failed > 0 && !active(b) && <Button size="sm" variant="outline" disabled={disabled || busy} onClick={retry}>{t("重试失败项", "Retry failures")}</Button>}
    </div>
    {expanded && <Failures fleet={fleet} batch={b} />}
  </div>;
}

// A retry may originate several screens below the confirmation panel.
function focusPreview(panel: HTMLDivElement | null) {
  panel?.focus();
}

export function ServerBatches({ fleet, rows, disabled, q, status, assignedNode }: {
  fleet: Fleet; rows: Agent[]; disabled: boolean; q?: string; status?: string; assignedNode?: string;
}) {
  const t = useText();
  const batches = useQuery({
    queryKey: ["batches"],
    queryFn: ({ signal }) => fleet.request<{ items: Batch[] }>("batches", "GET", undefined, signal),
    refetchInterval: query => query.state.data?.items.some(active) ? 1200 : 10000,
  }, fleet.client);
  const preview = useMutation({
    mutationFn: (selection: Selection) => fleet.request<Preview>("batches/preview", "POST", selection),
  }, fleet.client);
  const command = useMutation({
    mutationFn: (body: { token: string } | { cancel: string }) => "cancel" in body
      ? fleet.request(path(body.cancel) + "/cancel", "POST", {})
      : fleet.request("batches", "POST", body),
    onSettled: async () => {
      preview.reset();
      await fleet.client.invalidateQueries();
    },
  }, fleet.client);
  function prepare(selection: Selection) {
    command.reset();
    preview.mutate(selection);
  }
  const plan = preview.data;
  const selection = preview.variables;
  const stopping = plan?.action === "stop";
  const items = batches.data?.items.filter(b => !assignedNode || b.assignedNode === assignedNode) ?? [];
  const error = preview.error || command.error || batches.error;
  function row(b: Batch) {
    return <BatchRow key={b.id} fleet={fleet} batch={b} busy={command.isPending || preview.isPending || !!plan} disabled={disabled}
      cancel={() => command.mutate({ cancel: b.id })} retry={() => prepare({ retryOf: b.id })} />;
  }
  return <>
    {error && <ErrorAlert error={error} />}
    {disabled && <p role="status" className="px-4 py-2 text-sm text-muted-foreground">{t("当前无法执行批次写入，已有批次仍可查看。", "Batch writes are currently unavailable. Existing batches remain readable.")}</p>}
    {preview.isPending ? <p role="status" className="p-4">{t("正在核对可操作项…", "Checking eligible agents…")}</p>
      : plan && selection ? <div ref={focusPreview} tabIndex={-1} role="group" aria-label={t("批次预览", "Batch preview")} className="space-y-2 border-y bg-muted/30 p-4 text-sm">
        <p className="break-all">{("retryOf" in selection ? t("仅重试原批次失败项", "Retry failures only") + " · " + selection.retryOf
          : selection.ids ? t("本页所选", "Page selection") : t("跨页全部匹配项", "All matching pages"))} · {t("可操作", "Eligible")} {plan.total}</p>
        {plan.total > 0 && <>
          <p>{t("目标已固定，预览有效期 60 秒。离开页面后，已确认的命令会继续派发。", "Targets frozen for 60 seconds. Confirmed commands continue after you leave.")}
            {stopping && t("停止会中断任务并释放关联沙箱。", " Stopping interrupts work and releases attached sandboxes.")}</p>
          <Button size="sm" variant={stopping ? "destructive" : "default"} disabled={disabled || command.isPending}
            onClick={() => command.mutate({ token: plan.token })}>{stopping ? t("确认停止", "Confirm stop") : t("确认启动", "Confirm start")} ({plan.total})</Button>
        </>}
        <Button className="ms-2" size="sm" variant="outline" disabled={command.isPending} onClick={() => preview.reset()}>{t("取消", "Cancel")}</Button>
      </div> : <fieldset disabled={disabled || command.isPending} className="min-w-0">
        <BatchControls fleet={fleet} rows={rows} scope={assignedNode ?? ""} stopOnly={!!assignedNode}
          onPreview={(action, ids) => prepare({ action, assignedNode, q, status, ...(ids ? { ids } : { all: true }) })} />
      </fieldset>}
    {items.length > 0 && <div aria-label={t("最近批次", "Recent batches")} role="region">
      {items.filter((b, i) => i === 0 || active(b)).map(row)}
      {items.slice(1).some(b => !active(b)) && <Disclosure summary={<span className="px-4 py-2 text-sm">{t("更早的批次", "Earlier batches")}</span>}>
        {items.slice(1).filter(b => !active(b)).map(row)}
      </Disclosure>}
    </div>}
  </>;
}
