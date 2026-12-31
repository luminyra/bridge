import { ConfirmDialog } from "@luminyra/console/confirm-dialog";
import { DataTable } from "@luminyra/console/data-table/data-table";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { GatewayStatus } from "@luminyra/console/gateway-status";
import { columns } from "@luminyra/console/lib/table";
import { PageHeader } from "@luminyra/console/page-header";
import { Figure, Figures, Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { When } from "@luminyra/console/when";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { api, ApiError } from "@/lib/api";
import { gatewaysPath, gatewaysQuery, type Snapshot } from "@/lib/gateways";
import { qk } from "@/lib/query-keys";

// unreadable are the nodes too old for the release, when weir refuses for them.
const unreadable = (e: ApiError) => /^gateways (.+) cannot read release schema/.exec(e.message)?.[1];

type Review = { title: string; description: string; label: string } & (
  | { action: "publish"; body: Pick<Snapshot, "revision" | "draft">; changes: Snapshot["changes"] }
  | { action: "rollback"; body: { revision: number; source: number } }
  | { action: "drain"; body: { id: string; draining: boolean } }
);

function Changes({ changes, links }: { changes: Snapshot["changes"]; links?: boolean }) {
  const { t } = useTranslation();
  return <dl className="grid gap-3 text-sm">
    {(["routes", "providers"] as const).map(group =>
      <div key={group} className="grid gap-1 sm:grid-cols-[8rem_1fr]">
        <dt className="font-medium">{links ? <Link className="text-link hover:underline" to={group === "routes" ? "/routes" : "/providers"}>{t(group === "routes" ? "gateways.routes" : "gateways.providers")}</Link> : t(group === "routes" ? "gateways.routes" : "gateways.providers")}</dt>
        <dd className="break-all">{changes[group].join(" · ") || "—"}</dd>
      </div>)}
  </dl>;
}

export function Gateways() {
  const { t } = useTranslation();
  const client = useQueryClient();
  // Keep the reviewed draft and its optimistic write token together across polls.
  const [review, ask] = useState<Review>();
  const q = useQuery({ ...gatewaysQuery, refetchInterval: 15_000 });
  const header = <PageHeader title={t("nav.pages.gateways")} description={q.data ? t(q.data.mode === "serve" ? "gateways.serve" : "gateways.control") : undefined}
    actions={<>
      <Link className="text-sm text-link hover:underline" to="/audit">{t("nav.pages.audit")}</Link>
      <Button variant="outline" disabled={q.isFetching} onClick={() => void q.refetch()}>
        <RefreshCw data-icon="inline-start" className={q.isFetching ? "animate-spin" : undefined} />{t("common.refresh")}
      </Button>
    </>} />;
  if (q.error) return <>{header}{q.error instanceof ApiError && q.error.status === 404
    ? <p className="text-sm text-muted-foreground">{t("gateways.legacy")}</p> : <ErrorAlert error={q.error} />}</>;
  if (!q.data) return <>{header}<Skeleton className="h-52 rounded-xl" /></>;
  const { revision, nodes, releases, draft, changes } = q.data;
  const online = nodes.filter(v => v.online);
  const changed = changes.routes.length + changes.providers.length > 0;
  const n = columns<Snapshot["nodes"][number]>();
  const nodeColumns = n.columns([
    n.accessor("id", { header: t("gateways.node"), cell: c => <div><strong>{c.getValue()}</strong><p className="text-xs text-muted-foreground">{c.row.original.version}</p></div> }),
    n.display({ id: "state", header: t("gateways.status"), cell: c => <div className="grid gap-1">
      <GatewayStatus node={c.row.original} revision={revision} />
      {c.row.original.error && c.row.original.reason && <p className="max-w-80 text-xs break-words whitespace-normal text-destructive">{c.row.original.reason}</p>}
    </div> }),
    n.accessor("inflight", { header: t("gateways.inflight") }),
    n.accessor("requests", { header: t("gateways.requests") }),
    n.accessor("seen_at", { header: t("gateways.heartbeat"), cell: c => <When value={c.getValue()} ago /> }),
    n.display({ id: "actions", header: t("gateways.actions"), cell: ({ row: { original: v } }) => {
      const label = t(v.draining ? "gateways.resume" : "gateways.drain");
      return <Button variant="outline" size="sm" onClick={() => ask({
        action: "drain", body: { id: v.id, draining: !v.draining }, title: label + " " + v.id + "?", label,
        description: t(v.draining ? "gateways.resumeNote" : "gateways.drainNote"),
      })}>{label}</Button>;
    } }),
  ]);
  const r = columns<Snapshot["releases"][number]>();
  const history = r.columns([
    r.accessor("revision", { header: t("gateways.revision"), cell: c => "#" + c.getValue() }),
    r.accessor("created_at", { header: t("gateways.published"), cell: c => <When value={c.getValue()} /> }),
    r.accessor("source", { header: t("gateways.source"), cell: c => c.getValue() ? "#" + c.getValue() : t("gateways.original") }),
    r.accessor("routes", { header: t("gateways.routes") }),
    r.accessor("providers", { header: t("gateways.providers") }),
    r.display({ id: "actions", header: t("gateways.actions"), cell: ({ row: { original: v } }) =>
      v.revision === revision ? "—" : <Button variant="outline" size="sm" onClick={() => ask({
        action: "rollback", body: { revision, source: v.revision },
        title: t("gateways.confirmRollback", { source: v.revision }), label: t("gateways.rollback"),
        description: t("gateways.rollbackNote", { routes: v.routes, providers: v.providers }),
      })}>{t("gateways.rollback")}</Button> }),
  ]);
  return <>
    {header}
    <div className="grid min-w-0 gap-5">
      <Figures>
        <Figure label={t("gateways.current")} value={revision ? "#" + revision : t("gateways.none")} />
        <Figure label={t("gateways.online")} value={online.length + " / " + nodes.length} />
        <Figure label={t("gateways.confirmed")} value={revision ? online.filter(v => v.revision === revision && !v.error).length + " / " + nodes.length : "—"} />
        <Figure label={t("gateways.inflight")} value={online.reduce((sum, v) => sum + v.inflight, 0)} />
      </Figures>
      <Section title={t("nav.pages.gateways")} description={t("gateways.note")} flush>
        <DataTable data={nodes} columns={nodeColumns} rowId={v => v.id} search={t("gateways.search")} empty={t("gateways.empty")} />
      </Section>
      <Section title={t("gateways.draft")} description={t("gateways.binding")} action={<Button size="sm" disabled={!!revision && !changed} onClick={() => ask({
        action: "publish", body: { revision, draft }, changes, title: t("gateways.confirmPublish"),
        label: t("gateways.publish"), description: t("gateways.publishNote", { revision }),
      })}>{t("gateways.review")}</Button>}>
        <Changes changes={changes} links />
        {!changed && <p className="mt-2 text-sm text-muted-foreground">{t("gateways.unchanged")}</p>}
      </Section>
      <Section title={t("gateways.history")} flush>
        <DataTable data={releases} columns={history} rowId={v => String(v.revision)} empty={t("gateways.none")} />
      </Section>
      {review && <ConfirmDialog open onOpenChange={open => { if (!open) ask(undefined); }} title={review.title}
        description={review.description} confirmLabel={review.label} invalidates={[qk.gateways(), ["audit"]]}
        onConfirm={async () => {
          try {
            z.object({ ok: z.literal(true) }).parse(await api.post(gatewaysPath + "/" + review.action, review.body));
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
              void client.invalidateQueries({ queryKey: qk.gateways() });
              const nodes = unreadable(error);
              throw new Error(nodes ? t("gateways.unreadable", { nodes }) : t("gateways.conflict"));
            }
            throw error;
          }
        }}>
        {review.action === "publish" && <Changes changes={review.changes} />}
      </ConfirmDialog>}
    </div>
  </>;
}
