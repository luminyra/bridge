import { StatusPill } from "@luminyra/console/cells";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { moreLink } from "@luminyra/console/overview";
import { List, ListItem, Section } from "@luminyra/console/section";
import { When } from "@luminyra/console/when";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { takeProbe, useByName } from "@/context/services";
import { useSession } from "@/context/session";
import { type Crew, type Tide, stateLabel, triggerLabel } from "@/features/operations/scheduler/model";
import { call } from "@/lib/call";
import { sessionOf, signedIn } from "@/lib/sessions";
import { useText } from "./text";

export const nodeHref = (node: string, command?: string) => "#/fleet/nodes?" + new URLSearchParams({ node, ...(command && { command }) });

// Crew and Tide may use different Ward audiences. Read only through each service's
// own authorized session; a Fleet admin token alone grants neither snapshot.
function useSnapshot<K extends "crew" | "tide">(name: K) {
  type Snapshot = { crew: Crew; tide: Tide }[K];
  const { config } = useSession();
  const service = useByName(name);
  const client = useQueryClient();
  const session = sessionOf(config, name), path = "/api/" + name;
  const open = service?.standing === "open" && signedIn(config, name);
  const query = useQuery({
    queryKey: ["fleet-scheduler", name, config.services[name]?.server, config.issuer, config.services[name]?.client_id ?? config.client_id, session.claims().sub, session.revision()],
    enabled: open,
    queryFn: () => takeProbe<Snapshot>(client, name, path) ?? call<Snapshot>(config, name, path),
    staleTime: 10_000, refetchInterval: open ? 15_000 : false, retry: false,
  });
  return { open, standing: service?.standing, error: service?.error ?? (open ? query.error : null), data: open && !query.error ? query.data : undefined };
}

function Transitions({ id }: { id: string }) {
  const t = useText(), q = useSnapshot("tide");
  if (!q.open && q.standing !== "failed") return null;
  const rows = q.data?.transitions.filter(row => row.id === id) ?? [];
  return <Section flush title={t("最近状态变更", "Recent transitions")} description={t("Tide · 本次启动保留的最近 100 条记录，按命令 ID 匹配。", "Tide · matching command ID among the last 100 transitions since startup.")}
    action={q.open && q.data?.enabled && <a href={"#/tide?process=" + encodeURIComponent(id)} className={moreLink}>{t("在 Tide 查看流程", "Open in Tide")}</a>}>
    {q.error ? <ErrorAlert error={q.error} className="m-4" /> : <List loading={!q.data} empty={q.data && (!q.data.enabled ? t("此实例未启用远程调度。", "Remote scheduling is disabled.") : !rows.length && t("保留的变更中没有此命令的记录。", "No matching transitions in the retained history."))}>
      {rows.map(r => <ListItem key={r.version} className="flex-wrap"><div className="min-w-0 break-words">
        <strong className="font-medium">{r.from && t(stateLabel(r.from, true), r.from) + " → "}{t(stateLabel(r.to, true), r.to)}</strong>
        <p className="text-xs text-muted-foreground">{[r.event, t(triggerLabel(r.trigger, true), r.trigger), "v" + r.version].filter(Boolean).join(" · ")}</p></div><When value={r.time} /></ListItem>)}
    </List>}
  </Section>;
}

export function NodeCommands({ node, command }: { node: string; command: string | null }) {
  const t = useText(), q = useSnapshot("crew");
  if (!q.open && q.standing !== "failed") return command ? <p role="status">{t("当前无法查看此命令。", "This command is unavailable.")}</p> : null;
  const rows = q.data?.commands.filter(c => c.executor === node && (!command || c.id === command)) ?? [];
  const selected = command && rows[0];
  return <>
    <Section flush title={command ? t("调度命令", "Scheduling command") : t("未完成命令", "Outstanding commands")} description={t("Crew · 当前节点的命令快照。", "Crew · current command snapshot for this worker.")}
      action={q.open && q.data?.enabled && <a className={moreLink} href={"#/crew?" + new URLSearchParams(selected ? { command: selected.id } : { node })}>{t("在 Crew 查看", "Open in Crew")}</a>}>
      {q.error ? <ErrorAlert error={q.error} className="m-4" /> : <List loading={!q.data} empty={q.data && (!q.data.enabled ? t("此实例未启用远程调度。", "Remote scheduling is disabled.") : !rows.length && (command ? t("当前节点返回的未完成命令中没有这条记录。", "This command is not in this worker’s returned outstanding commands.") : t("当前快照没有返回此节点的未完成命令。", "No outstanding commands returned for this worker.")))}>
        {rows.map(c => <ListItem key={c.id} className="flex-wrap"><div className="min-w-0 grow"><strong className="break-all font-mono text-sm">{c.id}</strong><p className="text-xs text-muted-foreground">{t("投递", "Deliveries")} {c.delivery} · {t("尝试", "Attempts")} {c.attempts} · <When value={c.updated} /></p></div>
          <StatusPill tone={c.state === "unknown" ? "warn" : "info"}>{t(stateLabel(c.state, true), c.state)}</StatusPill>
          {!command && <a className={moreLink} href={nodeHref(node, c.id)}>{t("调度详情", "Command details")}</a>}
        </ListItem>)}
      </List>}
      {q.data?.more && <p className="px-4 pb-3 text-xs text-muted-foreground">{t("当前快照仅返回部分未完成命令。", "This snapshot contains only part of the outstanding queue.")}</p>}
    </Section>
    {q.data?.enabled && selected && <Transitions id={selected.id} />}
  </>;
}
