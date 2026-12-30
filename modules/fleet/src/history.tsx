import { StatusPill } from "@luminyra/console/cells";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { PageHeader } from "@luminyra/console/page-header";
import { List, ListItem, Section } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { SuggestionInput } from "@luminyra/console/suggestion-input";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { time } from "@luminyra/console/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useGo } from "@/hooks/use-go";
import { FleetError, type Fleet } from "./api";
import {
  auditActions,
  filterKeys,
  historyParams,
  outcomes,
  parseHistory,
  taskStates,
  type AuditRecord,
  type Filters,
  type HistoryKind,
  type TaskRecord,
} from "./history-model";
import { useText } from "./text";

const labels: Record<string, [string, string]> = {
  running: ["执行中", "Running"],
  completed: ["已完成", "Completed"],
  failed: ["失败", "Failed"],
  aborted: ["已取消", "Aborted"],
  interrupted: ["已中断", "Interrupted"],
  success: ["成功", "Success"],
  "agent.create": ["创建智能体", "Create agent"],
  "agent.update": ["更新配置", "Update agent"],
  "agent.delete": ["删除智能体", "Delete agent"],
  "agent.start": ["启动", "Start"],
  "agent.stop": ["停止", "Stop"],
  "agent.restart": ["重启", "Restart"],
  "agent.prompt": ["提交任务", "Submit task"],
  "agent.abort": ["取消任务", "Abort task"],
  "batch.start": ["批量启动", "Batch start"],
  "batch.stop": ["批量停止", "Batch stop"],
  "batch.cancel": ["取消批次", "Cancel batch"],
  "batch.retry": ["重试失败项", "Retry failures"],
  "node.pause": ["暂停调度", "Pause scheduling"],
  "node.resume": ["恢复调度", "Resume scheduling"],
  "node.limit": ["设置容量上限", "Set capacity limit"],
  "node.reset": ["恢复默认容量", "Reset capacity"],
  "agent.import": ["导入配置", "Import agents"],
  user: ["用户", "User"],
  system: ["系统", "System"],
};
const word = (t: ReturnType<typeof useText>, key: string) => (Object.hasOwn(labels, key) ? t(...labels[key]) : key);
const address = (kind: HistoryKind, filters: Filters) => {
  const params = historyParams(kind, filters);
  return "/fleet/" + kind + (params.size ? "?" + params : "");
};
function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-end gap-1.5">
      <label className="text-xs font-medium" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  );
}
function TaskLine({ row }: { row: TaskRecord }) {
  const t = useText();
  const status = row.status;
  return (
    <ListItem className="grid items-start gap-2 py-3 md:grid-cols-[1.1fr_1.4fr_auto]">
      <div className="min-w-0">
        <a className={moreLink} href={"#/fleet/agents?agent=" + encodeURIComponent(row.agentId)}>
          {row.agentName || row.agentId}
        </a>
        <p className="break-all text-xs text-muted-foreground">
          {row.agentId} · {row.model}
        </p>
      </div>
      <div className="min-w-0">
        <p className="tabular-nums">
          {time(row.startedAt)} <span className="text-xs text-muted-foreground">{t("开始", "started")}</span>
        </p>
        {row.finishedAt ? (
          <p className="text-xs text-muted-foreground">
            {time(row.finishedAt)} {t("结束", "ended")}
          </p>
        ) : (
          status !== "running" && <p className="text-xs text-muted-foreground">{t("结束时间未记录", "End time not recorded")}</p>
        )}
        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{row.id}</p>
      </div>
      <div>
        <StatusPill
          tone={status === "failed" ? "bad" : status === "completed" ? "ok" : status === "interrupted" ? "warn" : status === "running" ? "info" : "off"}
        >
          {word(t, status)}
        </StatusPill>
      </div>
    </ListItem>
  );
}
function AuditLine({ row }: { row: AuditRecord }) {
  const t = useText();
  return (
    <ListItem className="grid items-start gap-2 py-3 md:grid-cols-[1fr_1.2fr_auto]">
      <div className="min-w-0">
        <strong className="font-medium">{word(t, row.action)}</strong>
        <p className="text-xs text-muted-foreground">{time(row.at)}</p>
      </div>
      <div className="min-w-0 text-sm">
        <p className="break-all">
          {word(t, row.actorKind)} · {row.actorId || "—"}
        </p>
        {row.batchId && <span className="break-all">{t("批次", "Batch")} · {row.batchId}</span>}
        {row.nodeId && <a href={"#/fleet/nodes?node=" + encodeURIComponent(row.nodeId)} className={moreLink}>{t("节点", "Worker")} · {row.nodeId}</a>}
        {row.agentId && (
          <a href={"#/fleet/agents?agent=" + encodeURIComponent(row.agentId)} className="break-all text-xs text-brand-ink hover:underline">
            {t("智能体", "Agent")} · {row.agentId}
          </a>
        )}
        <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{row.id}</p>
      </div>
      <div>
        <StatusPill tone={row.outcome === "success" ? "ok" : "bad"}>{word(t, row.outcome)}</StatusPill>
      </div>
    </ListItem>
  );
}

function Records({ kind, fleet, filters }: { kind: HistoryKind; fleet: Fleet; filters: Filters }) {
  const t = useText(),
    go = useGo(),
    tasks = kind === "tasks";
  const [draft, setDraft] = useState(filters),
    [cursors, setCursors] = useState<string[]>([""]);
  const params = historyParams(kind, filters),
    active = params.size > 0;
  params.set("limit", "20");
  const cursor = cursors[cursors.length - 1];
  if (cursor) params.set("cursor", cursor);
  const path = kind + "?" + params;
  const query = useQuery(
    {
      queryKey: ["history", path],
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      queryFn: async ({ signal }) => {
        const parsed = parseHistory(kind, await fleet.request<unknown>(path, "GET", undefined, signal));
        if (!parsed.success)
          throw new Error(t("智能体工作台返回了无法识别的历史记录，请检查服务版本。", "Fleet returned an invalid history response. Check the service version."));
        return parsed.data;
      },
    },
    fleet.client,
  );
  const offline = query.error instanceof FleetError ? query.error.status : 0;
  const unavailable = offline === 501 || offline === 404;
  const current = !query.error ? query.data : undefined;
  const options = (key: "status" | "action" | "outcome", values: readonly string[]) => {
    const all = Array.from(new Set([...values, ...(draft[key] ? [draft[key]!] : [])]));
    return (
      <SelectDropdown
        id={"filter-" + key}
        value={draft[key] || "all"}
        items={[{ value: "all", label: t("全部", "All") }, ...all.map((v) => ({ value: v, label: word(t, v) }))]}
        onChange={(value) => setDraft({ ...draft, [key]: value === "all" ? "" : value })}
      />
    );
  };
  const title = tasks ? t("任务历史", "Task history") : t("操作审计", "Audit log");
  const refresh = () => {
    if (cursors.length === 1) return void query.refetch();
    const first = new URLSearchParams(params);
    first.delete("cursor");
    void fleet.client.invalidateQueries({ queryKey: ["history", kind + "?" + first], exact: true, refetchType: "none" });
    setCursors([""]);
  };
  const rows = current?.items || [];
  const agents = Array.from(new Set(rows.flatMap((r) => (r.agentId ? [r.agentId] : []))));
  return (
    <>
      <PageHeader
        title={title}
        description={
          tasks
            ? t(
                "按开始时间从新到旧查看提交给智能体的任务。仅记录任务元数据，不包含提示词和回复。",
                "Tasks submitted to agents, newest start first. Records contain metadata only, without prompts or responses.",
              )
            : t("按时间查看智能体工作台记录的管理操作、操作者和结果。", "Review recorded Fleet management actions, actors and outcomes, newest first.")
        }
        actions={
          <Button variant="outline" size="sm" disabled={query.isFetching} onClick={refresh}>
            <RefreshCw />
            {t("刷新", "Refresh")}
          </Button>
        }
      />
      <div className="grid min-w-0 gap-4">
        <form
          className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:flex xl:flex-wrap xl:items-end"
          onSubmit={(ev) => {
            ev.preventDefault();
            const next = address(kind, draft);
            if (next === address(kind, filters)) refresh();
            else go(next);
          }}
        >
          <Field id="filter-agent" label={t("智能体标识", "Agent ID")}>
            <SuggestionInput
              id="filter-agent"
              openOnInputClick
              items={agents}
              value={draft.agent || ""}
              onChange={(agent) => setDraft({ ...draft, agent })}
              placeholder={t("输入完整标识或选择本页记录", "Exact ID or select from this page")}
            />
          </Field>
          {tasks ? (
            <Field id="filter-status" label={t("任务状态", "Task status")}>
              {options("status", taskStates)}
            </Field>
          ) : (
            <>
              <Field id="filter-actor" label={t("操作者标识", "Actor ID")}>
                <Input
                  id="filter-actor"
                  value={draft.actor || ""}
                  onChange={(ev) => setDraft({ ...draft, actor: ev.target.value })}
                  placeholder={t("输入完整标识", "Exact ID")}
                />
              </Field>
              <Field id="filter-action" label={t("操作", "Action")}>
                {options("action", auditActions)}
              </Field>
              <Field id="filter-outcome" label={t("结果", "Outcome")}>
                {options("outcome", outcomes)}
              </Field>
            </>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm">
              {t("查询", "Apply filters")}
            </Button>
            {(active || Object.values(draft).some(Boolean)) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft({});
                  if (active) go(address(kind, {}));
                }}
              >
                {t("清除", "Clear")}
              </Button>
            )}
          </div>
        </form>
        <Section
          flush
          title={tasks ? t("任务记录", "Task records") : t("操作记录", "Audit records")}
          description={
            current?.storage === "file" && !tasks
              ? t("本地文件记录。升级前未持久化的操作无法回溯。", "Local file records. Operations not recorded before the upgrade are unavailable.")
              : undefined
          }
        >
          {unavailable ? (
            <p className="px-4 py-5 text-sm" role="status">
              {offline === 404
                ? t("当前智能体工作台没有此查询接口，请升级服务。", "This Fleet version does not expose this query. Upgrade the service.")
                : t("当前智能体工作台实例未启用此记录源。", "This history source is not configured on this Fleet instance.")}
            </p>
          ) : query.error ? (
            <div className="grid justify-items-start gap-2 p-4">
              <ErrorAlert error={query.error} />
              <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
                {t("重试", "Try again")}
              </Button>
            </div>
          ) : (
            <List
              loading={query.isPending}
              empty={current && !rows.length && (active ? t("没有符合条件的记录。", "No matching records.") : t("尚无记录。", "No records yet."))}
            >
              {rows.map((row) => ("status" in row ? <TaskLine key={row.id} row={row} /> : <AuditLine key={row.id} row={row} />))}
            </List>
          )}
          {current && (
            <nav aria-label={t("历史分页", "History pagination")} className="flex items-center justify-between gap-2 border-t px-4 py-2 text-sm">
              <Button size="sm" variant="ghost" disabled={cursors.length === 1} onClick={() => setCursors((c) => c.slice(0, -1))}>
                {t("上一页", "Previous")}
              </Button>
              <span>{t("第 " + cursors.length + " 页", "Page " + cursors.length)}</span>
              <Button
                size="sm"
                variant="ghost"
                disabled={!current.nextCursor || cursors.includes(current.nextCursor)}
                onClick={() => setCursors((c) => [...c, current.nextCursor!])}
              >
                {t("下一页", "Next")}
              </Button>
            </nav>
          )}
        </Section>
      </div>
    </>
  );
}

export function FleetHistory({ kind, fleet }: { kind: HistoryKind; fleet: Fleet }) {
  const search = useLocation({ select: (l) => l.searchStr });
  const params = new URLSearchParams(search),
    filters: Filters = {};
  for (const key of filterKeys[kind]) {
    const value = params.get(key)?.trim();
    if (value) filters[key] = value;
  }
  return <Records key={address(kind, filters)} kind={kind} fleet={fleet} filters={filters} />;
}
