import { stateName, destination, useText } from "./text";
import { State } from "./state";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { takeProbe } from "@/context/services";
import { useGo } from "@/hooks/use-go";
import { useLocation } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Bot, CircleAlert, Cpu, Database, MemoryStick, Plus, RefreshCw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { agentPath, type Action, type Agent, type Config, type Fleet, type Info } from "./api";
import { Editor, type Dialog } from "./editor";
import { Nodes } from "./nodes";
import { Detail } from "./detail";
import { MiB, stale } from "./resources";

function Summary({ agents }: { agents: Agent[] }) {
  const t = useText();
  const online = agents.filter((a) => a.pid > 0);
  const samples = online.flatMap((a) => a.samples?.slice(-1) ?? []);
  const partial = samples.length < online.length || samples.some((s) => stale(s.at, 12000));
  const boxes = online.filter((a) => a.template);
  const readings = boxes.flatMap((a) => a.samples?.at(-1)?.container ?? []).filter((s) => !stale(s.at));
  const missing = readings.length < boxes.length;
  const cpuPending = readings.some((s) => s.cpu == null);
  const stats = [
    { icon: Bot, title: t("在线 Agent", "Agents online"), value: online.length, unit: "/ " + agents.length },
    { icon: Activity, title: t("执行任务中", "Busy agents"), value: online.filter((a) => a.status === "busy").length, unit: t("个", "") },
    { icon: Cpu, title: t("进程树 CPU", "Process tree CPU"), value: partial ? "—" : samples.reduce((n, s) => n + s.cpu, 0).toFixed(1), unit: "%" },
    {
      icon: MemoryStick,
      title: t("进程树 RSS", "Process tree RSS"),
      value: partial ? "—" : (samples.reduce((n, s) => n + s.rss, 0) / MiB).toFixed(1),
      unit: "MiB",
    },
  ];
  if (boxes.length)
    stats.push(
      {
        icon: Cpu,
        title: t("容器 CPU", "Container CPU"),
        value: missing || cpuPending ? "—" : readings.reduce((n, s) => n + (s.cpu ?? 0), 0).toFixed(1),
        unit: "%",
      },
      {
        icon: MemoryStick,
        title: t("容器工作集", "Container working set"),
        value: missing ? "—" : (readings.reduce((n, s) => n + s.memory, 0) / MiB).toFixed(1),
        unit: "MiB",
      },
    );
  return (
    <section aria-label={t("概览", "Overview")} className="rounded-xl border bg-card py-4">
      <div className={"grid grid-cols-2 gap-y-4 md:divide-x " + (boxes.length ? "md:grid-cols-6" : "md:grid-cols-4")}>
        {stats.map(({ icon: Icon, title, value, unit }) => (
          <div key={title} className="min-w-0 px-3 max-md:even:border-l xl:px-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon size={16} />
              {title}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums wrap-anywhere xl:text-2xl">
              {value} <span className="text-sm font-normal text-muted-foreground">{unit}</span>
            </div>
          </div>
        ))}
      </div>
      {(missing || cpuPending) && (
        <p role="status" className="mt-3 border-t px-4 pt-3 text-xs text-muted-foreground">
          {missing ? t(`容器采样不完整（${readings.length}/${boxes.length}），暂不显示容器合计。`, `Container samples incomplete (${readings.length}/${boxes.length}). Totals unavailable.`) : t("正在等待下一次采样计算容器 CPU。", "Waiting for another sample to calculate container CPU usage.")}
        </p>
      )}
    </section>
  );
}

export function Dashboard({ fleet }: { fleet: Fleet }) {
  const t = useText();
  const go = useGo();
  const deck = useQueryClient();
  const requested = useLocation({ select: (l) => new URLSearchParams(l.searchStr).get("agent") });
  const [first, setFirst] = useState("");
  const select = (id: string) => go(id ? "/fleet?agent=" + encodeURIComponent(id) : "/fleet");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Dialog>();
  const info = useQuery(
    { queryKey: ["info"], queryFn: ({ signal }) => takeProbe<Info>(deck, "fleet", "/api/info") ?? fleet.request<Info>("info", "GET", undefined, signal), refetchInterval: 5000 },
    fleet.client,
  );
  const list = useQuery(fleet.agents(), fleet.client);
  const agents = list.data ?? [];
  const filtered = agents.filter((a) =>
    [a.id, a.model, a.name, a.workspace, stateName(t, a.status), destination(t, a.node), a.assignedNode ?? "", a.template ?? "", a.sandboxId ?? ""].some(
      (s) => s.toLowerCase().includes(search.trim().toLowerCase()),
    ),
  );
  const selected = requested
    ? agents.find((a) => a.id === requested)
    : filtered.find((a) => a.id === first) ?? filtered[0];
  // Keep the selection stable when another operator adds or renames an agent.
  useEffect(() => {
    if (!first && !requested && selected) setFirst(selected.id);
  }, [first, requested, selected]);
  const current = useQuery(
    {
      queryKey: ["agent", selected?.id],
      enabled: !!selected,
      refetchInterval: 2000,
      queryFn: ({ signal }) => fleet.request<Agent>(agentPath(selected!.id), "GET", undefined, signal),
    },
    fleet.client,
  );
  const change = useMutation(
    {
      mutationFn: async (run: () => Promise<unknown>) => {
        await run();
      },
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
  function act(a: Agent, action: Action, text?: string, done?: () => void) {
    if (action === "stop" || action === "restart" || action === "delete") return open({ action, agent: a });
    change.mutate(async () => {
      await fleet.request(agentPath(a.id) + "/" + action, "POST", text ? { text } : undefined);
      done?.();
    });
  }
  function save(dialog: Dialog, body?: Config) {
    change.mutate(async () => {
      const create = dialog.action === "create";
      const path = create ? "agents" : agentPath(dialog.agent.id);
      if (!body) {
        await fleet.request(path + (dialog.action === "delete" ? "" : "/" + dialog.action), dialog.action === "delete" ? "DELETE" : "POST");
        if (dialog.action === "delete") select(agents.find((a) => a.id !== dialog.agent.id)?.id ?? "");
        return;
      }
      const saved = await fleet.request<Agent>(path, create ? "POST" : "PUT", body);
      setSearch("");
      select(saved.id);
    });
  }
  const error = list.error ?? info.error ?? current.error ?? (!modal ? change.error : null);
  const busy = change.isPending;
  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex items-center gap-2">
        <div className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-xl font-semibold sm:text-2xl">{t("Agent 管理", "Manage agents")}</h1>
          {info.data?.storage && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Database size={14} aria-hidden="true" />
              {t("调度存储", "Scheduler storage")} · {info.data.storage === "postgres" ? "PostgreSQL" : t("内存", "In memory")}
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={t("刷新数据", "Refresh data")}
          onClick={() => {
            if (!busy) change.reset();
            void fleet.refresh();
          }}
        >
          <RefreshCw />
        </Button>
        <Button disabled={busy || !info.data} onClick={() => open({ action: "create" })}>
          <Plus />
          {t("新建 Agent", "New agent")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-2 wrap-anywhere text-destructive">
          <CircleAlert className="size-4 shrink-0" />
          {error.message}
        </p>
      )}
      {list.data && <Summary agents={agents} />}
      {!!info.data?.nodes?.length && <Nodes nodes={info.data.nodes} />}
      {list.isPending && <p role="status">{t("正在读取 Agent…", "Loading agents…")}</p>}
      {list.data && !agents.length && (
        <section className="grid justify-items-center gap-3 rounded-xl border bg-card px-4 py-20 text-center">
          <Bot className="size-10 text-muted-foreground" />
          <h2 className="text-lg font-semibold">{t("还没有 Agent", "No agents yet")}</h2>
          <p className="text-muted-foreground">{t("新建 Agent，选择模型和工作目录。启动后即可发送任务并查看资源占用。", "Create an agent with a model and a workspace. Start it to send tasks and view resource usage.")}</p>
        </section>
      )}
      {!!agents.length && (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(260px,27%)_minmax(0,1fr)]">
          <section aria-label={t("Agent 列表", "Agent list")} className="min-w-0 rounded-xl border bg-card">
            <div className="relative border-b p-3">
              <Search className="absolute top-6 left-6 size-4 text-muted-foreground" />
              <Input
                type="search"
                className="pl-9"
                aria-label={t("搜索 Agent", "Search agents")}
                placeholder={t("搜索名称、模型、节点或模板…", "Search by name, model, worker or template…")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="grid max-h-52 gap-1 overflow-y-auto p-2 lg:max-h-[65dvh]">
              {filtered.map((a) => (
                <button
                  type="button"
                  key={a.id}
                  aria-pressed={a.id === selected?.id}
                  className="min-w-0 rounded-lg border border-transparent p-3 text-left hover:bg-muted aria-pressed:border-primary/25 aria-pressed:bg-primary/5"
                  onClick={() => {
                    select(a.id);
                    if (!busy) change.reset();
                  }}
                >
                  <span className="flex items-center justify-between gap-2">
                    <strong className="truncate font-medium">{a.name}</strong>
                    <State agent={a} />
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {a.model} · {destination(t, a.assignedNode || a.node)}
                    {a.template && " · " + a.template}
                  </span>
                </button>
              ))}
              {!filtered.length && <p className="p-4 text-muted-foreground">{t("没有匹配的 Agent", "No matching agents")}</p>}
            </div>
          </section>
          {requested && !selected && (
            <p role="status">{t("当前列表中找不到此 Agent，请重新选择。", "Agent not found in this list. Choose another agent.")}</p>
          )}
          {current.data && (
            <Detail
              key={current.data.id}
              fleet={fleet}
              agent={current.data}
              pending={busy || !info.data}
              act={act}
              edit={() => open({ action: "edit", agent: current.data! })}
            />
          )}
          {current.isLoading && <p role="status">{t("正在读取详情…", "Loading details…")}</p>}
        </div>
      )}
      {modal && info.data && (
        <Editor
          modal={modal}
          berth={!!fleet.berth}
          info={info.data}
          waiting={busy}
          error={change.error?.message}
          close={() => open()}
          submit={(body) => save(modal, body)}
        />
      )}
    </div>
  );
}
