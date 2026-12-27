import { AppMark } from "@luminyra/console/app-mark";
import { StatusPill, TitleCell } from "@luminyra/console/cells";
import { DataTable } from "@luminyra/console/data-table/data-table";
import { Filters, TextFilter } from "@luminyra/console/filters";
import { columns } from "@luminyra/console/lib/table";
import { MemberAvatar } from "@luminyra/console/member-avatar";
import { PageHeader } from "@luminyra/console/page-header";
import { Card } from "@luminyra/console/ui/card";
import { When } from "@luminyra/console/when";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { useApps } from "@/context/apps";
import { useByName, useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { type Found, look, nameOf } from "@/lib/people";
import { asking } from "@/lib/ward-api";

const route = getRouteApi("/people");

// People finds a user by what they sign in with, or by their ID, in the
// picked app or in every one.
export function People() {
  const { t } = useTranslation();
  const { config } = useSession();
  const { q = "" } = route.useSearch();
  const navigate = useNavigate();
  const { app, current, list, loading, error } = useApps();
  const ward = useWard();
  const service = useByName("ward");
  const within = app ? list.filter((a) => a.appId === app) : list;
  const found = useQuery({ queryKey: ["people", app, q], queryFn: () => look(asking(config), within, q), enabled: !!ward && q !== "" && within.length > 0 });
  // Nobody is found only once ward was asked: until then it is loading, and
  // where ward cannot be asked, the page says why.
  const asked = q !== "";
  const failed = asked ? (service?.error ?? (ward ? error ?? found.error : null)) : null;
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
      <PageHeader title={t("nav.pages.people")} description={t(current ? "people.descriptionOf" : "people.description", { name: current?.name })} />
      {service?.standing === "apart" && <Link className="mb-4 inline-block text-sm underline" to={"/ward" as "/"}>{t("services.apart", { name: t("services.ward.name") })}</Link>}
      <Card className="gap-0 py-0">
        <Filters active={false} onClear={() => {}} search={<TextFilter search className="sm:w-80" label={t("common.search")} placeholder={t("people.by")} value={q} onChange={(q) => void navigate({ to: "/people", search: { q }, replace: true })} />}>
          {null}
        </Filters>
        <DataTable columns={cols} rowId={(f) => `${f.app.appId}/${f.user.userId}`} data={asked && ward ? found.data : []} loading={asked && (ward === undefined || (ward && loading) || found.isLoading)} error={failed} empty={service?.standing === "apart" ? t("services.apartHint") : !asked ? t("people.start") : ward === false ? t("people.noWard") : t("people.none", { query: q })} />
      </Card>
    </>
  );
}
