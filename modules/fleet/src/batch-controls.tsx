import { Button } from "@luminyra/console/ui/button";
import { Checkbox } from "@luminyra/console/ui/checkbox";
import { useEffect, useRef, useState } from "react";
import { agentPath, type Agent, type Fleet } from "./api";
import { runBatch } from "./batch";
import { useText } from "./text";

type Plan = { action: "start" | "stop"; scope: string; candidates: Agent[] };
type Progress = { done: number; total: number; errors: string[]; finished: boolean };

export function BatchControls({ fleet, rows, scope, stopOnly, onPreview }: { fleet: Fleet; rows: Agent[]; scope: string; stopOnly?: boolean; onPreview?: (action: Plan["action"], ids?: string[]) => void }) {
  const t = useText();
  const [plan, setPlan] = useState<Plan>();
  const [selected, select] = useState<string[]>([]);
  const [progress, update] = useState<Progress>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), [fleet]);
  const start = rows.filter(a => !a.pid && (a.status === "stopped" || a.status === "failed"));
  const stop = rows.filter(a => a.pid && (a.status === "running" || a.status === "busy"));

  async function submit({ action, candidates }: Plan) {
    if (controller.current || !selected.length) return;
    const items = candidates.filter(a => selected.includes(a.id));
    const control = controller.current = new AbortController();
    update({ done: 0, total: items.length, errors: [], finished: false });
    await runBatch(items, control.signal, a => fleet.request(agentPath(a.id) + "/" + action, "POST"), (a, error) => {
      update(p => p && { ...p, done: p.done + 1, errors: error === undefined ? p.errors : [...p.errors, a.name + " (" + a.id + ") · " + error] });
    });
    await fleet.client.invalidateQueries();
    controller.current = null;
    update(p => p && { ...p, finished: true });
  }

  if (progress) return <div className="space-y-2 p-4 text-sm">
    <p role="status">{t("已处理", "Processed")} {progress.done}/{progress.total} · {t("失败", "Failed")} {progress.errors.length}
      {progress.finished && progress.done < progress.total && " · " + t("未派发", "Not sent") + " " + (progress.total - progress.done)}</p>
    {progress.errors.map(e => <p key={e} className="break-words text-destructive">{e}</p>)}
    {progress.finished
      ? <Button size="sm" variant="outline" onClick={() => { update(undefined); setPlan(undefined); }}>{t("完成", "Done")}</Button>
      : <Button size="sm" variant="outline" onClick={() => controller.current?.abort()}>{t("停止后续派发", "Stop dispatching")}</Button>}
  </div>;
  if (!plan || plan.scope !== scope) {
    if (!onPreview && !stop.length && (stopOnly || !start.length)) return null;
    function open(action: Plan["action"], candidates: Agent[]) {
      select([]);
      setPlan({ action, candidates, scope });
    }
    return <div className="flex flex-wrap gap-2 px-4 py-2">
      {!stopOnly && <Button size="sm" variant="outline" disabled={!onPreview && !start.length} onClick={() => open("start", start)}>{t("批量启动", "Batch start")}</Button>}
      <Button size="sm" variant="outline" disabled={!onPreview && !stop.length} onClick={() => open("stop", stop)}>{t("批量停止", "Batch stop")}</Button>
    </div>;
  }
  const stopping = plan.action === "stop";
  const invalid = selected.some(id => !(stopping ? stop : start).some(a => a.id === id));
  return <div className="space-y-3 border-y bg-muted/30 p-4 text-sm">
    <p>{onPreview ? t("勾选本页，或预览所有页面的匹配项。", "Select on this page or preview matches across all pages.") : t("仅限当前页，最多同时发送 4 个请求。", "Current page only, up to 4 concurrent requests.")}
      {stopping && t("停止会中断任务并释放关联沙箱。", " Stopping interrupts work and releases attached sandboxes.")}</p>
    <label className="flex items-center gap-2"><Checkbox disabled={!plan.candidates.length} checked={!!selected.length && selected.length === plan.candidates.length} onCheckedChange={checked => select(checked === true ? plan.candidates.map(a => a.id) : [])} />{t("全选本页可操作项", "Select all eligible on this page")}</label>
    <div className="grid max-h-56 gap-2 overflow-auto sm:grid-cols-2">
      {plan.candidates.map(a => <label className="flex min-w-0 items-center gap-2" key={a.id}>
        <Checkbox checked={selected.includes(a.id)} onCheckedChange={checked => select(checked === true ? [...selected, a.id] : selected.filter(id => id !== a.id))} />
        <span className="break-all">{a.name} · {a.id}</span>
      </label>)}
    </div>
    {invalid && <p role="alert">{t("所选智能体已变化，请重新选择。", "Selection changed. Please reselect.")}</p>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={stopping ? "destructive" : "default"} disabled={!selected.length || invalid} onClick={() => onPreview ? onPreview(plan.action, selected) : void submit(plan)}>
        {onPreview ? t("预览所选", "Preview selection") : stopping ? t("确认停止", "Confirm stop") : t("确认启动", "Confirm start")} ({selected.length})
      </Button>
      {onPreview && <Button size="sm" variant="outline" onClick={() => onPreview(plan.action)}>{t("预览跨页全部匹配项", "Preview all matching pages")}</Button>}
      <Button size="sm" variant="outline" onClick={() => setPlan(undefined)}>{t("取消", "Cancel")}</Button>
    </div>
  </div>;
}
