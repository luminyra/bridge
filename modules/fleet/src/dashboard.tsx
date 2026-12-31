import { ServerBatches } from "./server-batches";
import { BatchControls } from "./batch-controls";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { useGo } from "@/hooks/use-go";
import { history } from "@/router";
import { useLocation } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bot, ChevronRight, CircleAlert, Database, Plus, RefreshCw, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { agentPath, controlPlaneUnavailable, FleetError, type Action, type Agent, type Config, type Fleet } from "./api";
import { isAgentStatus, pageSize } from "./agent-page";
import { Detail } from "./detail";
import { Editor, type Dialog } from "./editor";
import { State } from "./state";
import { destination, stateName, useText } from "./text";
import { useFleetInfo } from "./use-fleet-info";

type Directory = { q: string; status: string; page: number };
function address({ q, status, page }: Directory, agent = "", tab = "") {
  const params = new URLSearchParams();
  if (agent) params.set("agent", agent);
  if (agent && tab) params.set("tab", tab);
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (page > 0) params.set("page", String(page + 1));
  return "/fleet/agents" + (params.size ? "?" + params : "");
}

export function Dashboard({ fleet }: { fleet: Fleet }) {
  const t = useText();
  const go = useGo();
  const searchStr = useLocation({ select: (l) => l.searchStr });
  const params = new URLSearchParams(searchStr);
  const requested = params.get("agent") || "";
  const query = params.get("q") || "";
  const status = params.get("status") || "";
  const index = Number(params.get("page"));
  const page = Number.isSafeInteger(index) && Number.isSafeInteger(index * pageSize) && index > 0 ? index - 1 : 0;
  const directory = { q: query, status, page };
  const tab = params.get("tab") || "";
  const [draft, setDraft] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    setDraft(query);
    return () => clearTimeout(timer.current);
  }, [searchStr, query]);
  function search(value: string) {
    setDraft(value);
    clearTimeout(timer.current);
    if (value.trim() !== query) timer.current = setTimeout(() => history.replace(address({ ...directory, q: value.trim(), page: 0 })), 200);
  }
  const [modal, setModal] = useState<Dialog>();
  const info = useFleetInfo(fleet);
  const controlPlaneLost = controlPlaneUnavailable(info.data);
  const writesDisabled = !info.data || !!info.error || controlPlaneLost;
  const list = useQuery({ ...fleet.agents(query, page * pageSize, pageSize, 2500, status), enabled: !requested }, fleet.client);
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / pageSize));
  const reading = query !== draft.trim() || list.isPlaceholderData;
  useEffect(() => {
    if (!requested && list.isSuccess && !reading && page >= pages) history.replace(address({ q: query, status, page: pages - 1 }));
  }, [requested, list.isSuccess, reading, page, pages, status, query]);
  const current = useQuery(
    {
      queryKey: ["agent", requested],
      enabled: !!requested,
      refetchInterval: 2000,
      queryFn: ({ signal }) => fleet.request<Agent>(agentPath(requested), "GET", undefined, signal),
    },
    fleet.client,
  );
  const missing = current.error instanceof FleetError && current.error.status === 404;
  const change = useMutation(
    {
      mutationFn: async (run: () => Promise<void>) => run(),
      onSuccess: async () => {
        await fleet.refresh();
        setModal(undefined);
      },
    },
    fleet.client,
  );
  function open(dialog?: Dialog) {
    change.reset();
    setModal(dialog);
  }
  function act(agent: Agent, action: Action, text?: string, done?: () => void) {
    if (writesDisabled && action !== "stop" && action !== "abort") return;
    if (action === "stop" || action === "restart" || action === "delete") return open({ action, agent });
    change.mutate(async () => {
      await fleet.request(agentPath(agent.id) + "/" + action, "POST", text ? { text } : undefined);
      done?.();
    });
  }
  function save(dialog: Dialog, body?: Config) {
    if (writesDisabled && dialog.action !== "stop") return;
    change.mutate(async () => {
      const create = dialog.action === "create";
      const path = create ? "agents" : agentPath(dialog.agent.id);
      if (!body) {
        await fleet.request(path + (dialog.action === "delete" ? "" : "/" + dialog.action), dialog.action === "delete" ? "DELETE" : "POST");
        if (dialog.action === "delete") go(address(directory));
      } else {
        const saved = await fleet.request<Agent>(path, create ? "POST" : "PUT", body);
        if (create) go(address({ q: "", status: "", page: 0 }, saved.id));
      }
    });
  }
  const error = info.error ?? (requested ? (missing ? null : current.error) : list.error) ?? (!modal ? change.error : null);
  const noAgents = !requested && !query && !status && list.isSuccess && !list.data.summary.total;
  const options = ["", "busy", "failed", "stopped", ...(isAgentStatus(status) && !["busy", "failed", "stopped"].includes(status) ? [status] : [])];
  return (
    <div className="grid min-w-0 gap-4">
      {requested && (
        <a href={"#" + address(directory)} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-brand-ink hover:underline">
          <ArrowLeft className="size-4" />
          {t("返回智能体目录", "Back to agent directory")}
        </a>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {requested ? (current.data?.name ?? t("智能体详情", "Agent details")) : t("智能体目录", "Agent directory")}
          </h1>
          {requested ? (
            <span className="break-all font-mono text-xs text-muted-foreground">{requested}</span>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              {t("选择智能体，查看运行信息、最近事件和资源采样。", "Select an agent to inspect its runtime, recent events and resource samples.")}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {info.data?.storage && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Database size={14} />
              {t("调度存储", "Scheduler storage")} · {info.data.storage === "postgres" ? "PostgreSQL" : t("内存", "In memory")}
            </span>
          )}
          <Button
            variant="outline"
            size="icon"
            aria-label={t("刷新数据", "Refresh data")}
            onClick={() => {
              if (!change.isPending) change.reset();
              void fleet.refresh();
            }}
          >
            <RefreshCw />
          </Button>
          {!requested && (
          <Button disabled={change.isPending || writesDisabled} onClick={() => open({ action: "create" })}>
              <Plus />
              {t("新建智能体", "New agent")}
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-2 wrap-anywhere text-destructive">
          <CircleAlert className="size-4 shrink-0" />
          {error.message}
        </p>
      )}
      {controlPlaneLost && <p role="status" className="rounded-md border border-warning bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
        {t("控制面不可用。仍可读取状态、停止智能体和取消任务，其他写入操作已暂停。", "The control plane is unavailable. You can still read the state, stop agents and cancel tasks. Other changes are paused.")}
      </p>}
      {requested ? (
        <>
          {missing && <p role="status">{t("未找到此智能体，请返回目录重新选择。", "Agent not found. Return to the directory to choose another agent.")}</p>}
          {current.isLoading && <p role="status">{t("正在读取详情…", "Loading details…")}</p>}
          {current.data && !missing && (
            <Detail
              key={current.data.id}
              fleet={fleet}
              agent={current.data}
              tab={tab}
              tabHref={(v) => "#" + address(directory, requested, v)}
              pending={change.isPending}
              paused={writesDisabled}
              act={act}
              edit={() => open({ action: "edit", agent: current.data! })}
            />
          )}
        </>
      ) : (
        <section aria-label={t("智能体列表", "Agent list")} className="min-w-0 rounded-xl border bg-card">
          <div className="flex flex-wrap items-center gap-3 border-b p-3 sm:p-4">
            <div className="relative min-w-0 basis-full sm:max-w-84">
              <Search className="absolute start-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="ps-9"
                type="search"
                aria-label={t("搜索智能体", "Search agents")}
                placeholder={t("搜索名称、模型、节点或模板…", "Search name, model, worker or template…")}
                value={draft}
                onChange={(ev) => search(ev.target.value)}
              />
            </div>
            <div role="group" aria-label={t("运行状态", "Runtime state")} className="flex flex-wrap gap-1">
              {options.map((v) => (
                <a
                  key={v}
                  aria-current={v === status || undefined}
                  className="rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted aria-[current=true]:bg-brand-wash aria-[current=true]:text-brand-ink"
                  href={"#" + address({ q: draft.trim(), status: v, page: 0 })}
                >
                  {isAgentStatus(v) ? stateName(t, v) : t("全部", "All")}
                </a>
              ))}
            </div>
          </div>
          {info.data?.batches
            ? <ServerBatches key={address(directory)} fleet={fleet} rows={list.data?.items ?? []} disabled={!!(reading || error) || writesDisabled} q={query} status={status} />
            : <fieldset disabled={writesDisabled} className="min-w-0"><BatchControls fleet={fleet} rows={reading || error || !info.data ? [] : list.data?.items ?? []} scope={address(directory)} /></fieldset>}
          {(list.isPending || reading) && !list.error && (
            <p role="status" className="p-4 text-sm text-muted-foreground">
              {t("正在读取智能体…", "Loading agents…")}
            </p>
          )}
          {noAgents && (
            <div className="grid justify-items-center gap-2 p-12 text-center">
              <Bot className="size-8 text-muted-foreground" />
              <h2 className="font-semibold">{t("还没有智能体", "No agents yet")}</h2>
              <p className="text-sm text-muted-foreground">{t("新建智能体，选择模型和工作目录。", "Create an agent with a model and workspace.")}</p>
            </div>
          )}
          {list.data && !list.error && !reading && !noAgents && (
            <>
              {!list.data.items.length && <p className="p-4 text-muted-foreground">{t("没有匹配的智能体", "No matching agents")}</p>}
              <ul className="divide-y">
                {list.data.items.map((a) => (
                  <li key={a.id}>
                    <a href={"#" + address(directory, a.id)} className="flex min-w-0 items-center gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:outline-ring">
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm font-medium">{a.name}</strong>
                        <span className="block truncate text-xs text-muted-foreground">
                          {a.id} · {a.model} · {destination(t, a.assignedNode || a.node)}
                          {a.template && " · " + a.template}
                        </span>
                      </span>
                      <State agent={a} />
                      <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          {list.data && !list.error && !noAgents && (
            <nav aria-label={t("智能体列表分页", "Agent list pagination")} className="flex flex-wrap items-center justify-between gap-1 border-t p-2 text-xs">
              <Button variant="ghost" size="sm" disabled={!page || reading} onClick={() => go(address({ ...directory, page: page - 1 }))}>
                {t("上一页", "Previous")}
              </Button>
              <span aria-live="polite" className="tabular-nums text-muted-foreground">
                {reading
                  ? "…"
                  : t(
                      "第 " + (page + 1) + "/" + pages + " 页 · " + list.data.total + " 项",
                      "Page " + (page + 1) + "/" + pages + " · " + list.data.total + " items",
                    )}
              </span>
              <Button variant="ghost" size="sm" disabled={page + 1 >= pages || reading} onClick={() => go(address({ ...directory, page: page + 1 }))}>
                {t("下一页", "Next")}
              </Button>
            </nav>
          )}
          {list.data?.legacy && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              {t("当前智能体工作台版本使用本地分页。升级服务可启用服务端搜索。", "This Fleet version uses local pagination. Upgrade Fleet for server-side search.")}
            </p>
          )}
        </section>
      )}
      {modal && (info.data || modal.action === "stop") && (
        <Editor
          modal={modal}
          berth={!!fleet.berth}
          info={info.data ?? { root: "", models: [] }}
          waiting={change.isPending}
          error={change.error?.message}
          close={() => open()}
          submit={(body) => save(modal, body)}
        />
      )}
    </div>
  );
}
