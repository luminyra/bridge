import { AppMark } from "@luminyra/console/app-mark";
import { StatusPill, TitleCell } from "@luminyra/console/cells";
import { DataTable } from "@luminyra/console/data-table/data-table";
import { Filters, TextFilter } from "@luminyra/console/filters";
import { nextApp } from "@luminyra/console/lib/host";
import { columns } from "@luminyra/console/lib/table";
import { MemberAvatar } from "@luminyra/console/member-avatar";
import { PageHeader } from "@luminyra/console/page-header";
import { Alert, AlertDescription, AlertTitle } from "@luminyra/console/ui/alert";
import { Button } from "@luminyra/console/ui/button";
import { Card } from "@luminyra/console/ui/card";
import { When } from "@luminyra/console/when";
import { useQueries } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { useByName, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { type Found, lookInPool, nameOf, onePerPool } from "@/lib/people";
import { asking } from "@/lib/ward-api";

const route = getRouteApi("/people");

// People finds a user by what they sign in with, or by their ID, in the
// picked app or in every one.
export function People() {
  const { t } = useTranslation();
  const { config } = useSession();
  const { q = "", app: page = "" } = route.useSearch();
  const navigate = useNavigate();
  const { app: picked, pick, list, loading, error } = useApps();
  // A deep link takes precedence on arrival, then follows the app picker.
  // Never issue a lookup against the previous app while the two synchronize.
  const before = useRef<{ page?: string }>({});
  const step = page ? nextApp(page, picked, before.current) : "same";
  const app = step === "pick" ? page : picked;
  useEffect(() => {
    if (loading) return;
    before.current = { page };
    if (step === "pick") pick(page);
    if (step === "go") void navigate({ to: "/people", search: { q, app: picked || undefined }, replace: true });
  }, [loading, page, picked, step, pick, navigate, q]);
  const ward = useWard();
  const service = useByName("ward");
  const current = list.find((a) => a.appId === app);
  const within = app ? list.filter((a) => a.appId === app) : list;
  const unavailable = !!ward && !loading && !error && !!app && !current;
  const query = q.trim();
  const asked = query !== "";
  const failed = asked ? (service?.error ?? (ward ? error : null)) : null;
  const pools = asked && ward && !failed ? onePerPool(within) : [];
  const answers = useQueries({ queries: pools.map((a) => ({
    queryKey: ["people", a.poolId, a.appId, query],
    queryFn: () => lookInPool(asking(config), a.appId, query),
  })) });
  const rows = answers.flatMap((answer, i) => answer.isSuccess ? answer.data.map((user) => ({ app: pools[i], user })) : []);
  const failures = answers.flatMap((answer, i) => answer.error ? [{ answer, error: answer.error, app: pools[i] }] : []);
  const pending = answers.some((answer) => answer.isPending);
  const col = columns<Found>();
  const cols = col.columns([
    col.display({
      id: "user",
      header: t("people.user"),
      cell: ({ row: { original: f } }) => (
        <Link to="/people/$app/$user" params={{ app: f.app.appId, user: f.user.userId }} search className="group block max-w-72 rounded-sm outline-ring focus-visible:outline-2">
          <TitleCell mark={<MemberAvatar name={nameOf(f.user)} size="sm" />} title={<span className="group-hover:text-brand-ink">{nameOf(f.user)}</span>} sub={<span className="font-mono" title={f.user.userId}>{f.user.userId}</span>} />
        </Link>
      ),
    }),
    col.display({ id: "contact", header: t("people.contact"), cell: ({ row: { original: f } }) => f.user.email || f.user.phone || f.user.username || "—" }),
    col.display({ id: "app", header: t("people.app"), cell: ({ row: { original: f } }) => <span className="flex items-center gap-2"><AppMark id={f.app.appId} name={f.app.name} icon={f.app.iconUrl} size="xs" beside />{f.app.name}</span> }),
    col.display({ id: "status", header: t("people.status"), cell: ({ row: { original: f } }) => <StatusPill tone={f.user.disabled ? "bad" : "ok"}>{t(f.user.disabled ? "people.disabled" : "people.active")}</StatusPill> }),
    col.display({ id: "since", header: t("common.created"), cell: ({ row: { original: f } }) => <When value={f.user.createTime} ago /> }),
  ]);
  return (
    <>
      <PageHeader title={t("nav.pages.people")} description={app ? t("people.descriptionOf", { name: current?.name ?? app }) : t("people.description")} />
      {service?.standing === "apart" && <Link className="mb-4 inline-block text-sm underline" to={"/ward" as "/"}>{t("services.apart", { name: t("services.ward.name") })}</Link>}
      <Card className="gap-0 py-0">
        <Filters active={false} onClear={() => {}} search={<TextFilter search className="sm:w-80" label={t("common.search")} placeholder={t("people.by")} value={q} onChange={(q) => void navigate({ to: "/people", search: { q, app: page || undefined }, replace: true })} />}>
          {null}
        </Filters>
        {unavailable ? (
          <div className="grid justify-items-center gap-3 p-5 text-center">
            <p role="status">{t("people.unavailable")}</p>
            <Button variant="outline" onClick={() => pick("")}>{t("people.searchAll")}</Button>
          </div>
        ) : (
          <>
            {failures.length > 0 && (
              <Alert variant="destructive" className="rounded-none border-x-0">
                <AlertTitle>{t("people.incomplete")}</AlertTitle>
                <AlertDescription>
                  <ul className="divide-y">
                    {failures.map(({ app: a, error, answer }) => {
                      const names = within.filter((b) => b.poolId === a.poolId).map((b) => b.name || b.appId).join(t("people.separator"));
                      return (
                        <li key={a.poolId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1">
                          <span>{t("people.poolError", { names, reason: error.message })}</span>
                          <Button size="sm" variant="outline" disabled={answer.isFetching} onClick={() => void answer.refetch()} aria-label={t("people.retryPool", { names })}>{t("people.retry")}</Button>
                        </li>
                      );
                    })}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {pending && rows.length > 0 && <p role="status" className="px-5 py-2 text-sm text-muted-foreground">{t("people.checking")}</p>}
            {(rows.length > 0 || pending || failures.length === 0) && (
              <DataTable columns={cols} rowId={(f) => f.app.appId + "/" + f.user.userId} data={rows} loading={asked && (ward === undefined || (ward && loading) || pending)} error={failed} empty={service?.standing === "apart" ? t("services.apartHint") : !asked ? t("people.start") : ward === false ? t("people.noWard") : t("people.none", { query })} />
            )}
          </>
        )}
      </Card>
    </>
  );
}
