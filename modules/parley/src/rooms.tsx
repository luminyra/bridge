import { memo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarX,
  CircleDashed,
  Headphones,
  LayoutGrid,
  Mic,
  MonitorUp,
  Phone,
  PhoneOff,
  Radio,
  RefreshCw,
  Search,
  UserRound,
  Video,
} from "lucide-react";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { StateBar } from "@luminyra/console/charts/state-bar";
import { Section, List, ListItem } from "@luminyra/console/section";
import { SelectDropdown } from "@luminyra/console/select-dropdown";
import { Badge } from "@luminyra/console/ui/badge";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@luminyra/console/ui/dialog";
import { ServiceResponseError } from "@/lib/service-client";

import { RoomPeople, type Access } from "./people";
import { safeRtcAlias } from "./rtc-node";

type Kind = "guest" | "audio" | "video";
type Room = {
  id: string;
  title: string;
  capacity: number;
  kind: Kind;
  status: "open" | "ended" | "expired";
  createdAt: string;
  expiresAt: string;
  endedAt: string | null;
  /** Public node alias. Older Parley versions omit this field. */
  rtcNode?: string;
};
type Page = { sessions: Room[]; next: string };
type Source = keyof typeof sources;
type Subscription = {
  layer?: "low" | "high";
  publisher: string;
  source: Source;
  connected: boolean;
  first?: { elapsedMs: number; path: "unknown" | "relay" | "direct" };
};
type Connection = { identity: string; published: Record<Source, boolean> | null; subscriptions?: Subscription[] };
type Presence = { exists: boolean; observedAt: string; connections: Connection[] };
type UnavailableRoom = { reason: "meetings.closedHint" | "meetings.lostAccess" };

const icons = { guest: Phone, audio: Headphones, video: Video };
const sources = { microphone: Mic, camera: Video, screen: MonitorUp } as const;
const sourceKeys = Object.keys(sources) as (keyof typeof sources)[];

const TrackSummary = memo(function TrackSummary({ connections }: { connections: Connection[] }) {
  const { t } = useTranslation();
  if (!connections.length) return null;
  const counts = { publishing: 0, silent: 0, unreported: 0 };
  for (const { published } of connections) {
    if (published && sourceKeys.some(key => published[key] === true)) counts.publishing++;
    else if (published && sourceKeys.every(key => published[key] === false)) counts.silent++;
    else counts.unreported++;
  }
  return <div className="px-4 sm:px-5"><StateBar label={t("meetings.mediaDistribution")} parts={[
    { key: "publishing", label: t("meetings.publishingConnections"), count: counts.publishing, tone: "ok", icon: Radio },
    { key: "silent", label: t("meetings.silentConnections"), count: counts.silent, tone: "info", icon: Headphones },
    { key: "unreported", label: t("meetings.unreportedConnections"), count: counts.unreported, tone: "off", icon: CircleDashed },
  ]}><h3 className="text-sm font-medium">{t("meetings.mediaDistribution")}</h3></StateBar></div>;
});

function Subscriptions({ identity, items }: { identity: string; items: Subscription[] }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const compact = items.length > 3;
  return (
    <div className="w-full">
      {compact && (
        <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {t("meetings.subscriptionDetails", { identity, count: items.length })}
        </Button>
      )}
      {(!compact || expanded) && (
        <ul className="w-full space-y-1 text-xs text-muted-foreground">
          {items.map(({ publisher, source, connected, first, layer }) => (
            <li className="break-words" key={JSON.stringify([publisher, source])}>
              {t("meetings.receiving", { publisher, source: t(`meetings.${source}` as const) })} ·{" "}
              {layer && <>{t(layer === "low" ? "meetings.lowLayer" : "meetings.highLayer")} ·{" "}</>}
              {t(connected ? "meetings.transportUp" : "meetings.transportDown")} ·{" "}
              {first ? t("meetings.firstMedia", {
                ms: first.elapsedMs,
                path: t(({ direct: "meetings.directPath", relay: "meetings.relayPath", unknown: "meetings.unknownPath" } as const)[first.path]),
              }) : t("meetings.noFirstMedia")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const pageSize = 20;

const MediaConnections = memo(function MediaConnections({ connections, exists }: Pick<Presence, "connections" | "exists">) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const needle = filter.trim().toLowerCase();
  const matching = needle ? connections.filter(c => c.identity.toLowerCase().includes(needle)) : connections;
  const pageCount = Math.ceil(matching.length / pageSize);
  const lastPage = Math.max(0, pageCount - 1);
  // A refreshed snapshot can remove the current page.
  if (page > lastPage) setPage(lastPage);
  return (
    <>
      <TrackSummary connections={connections} />
      {(connections.length > pageSize || filter) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5">
          <Input type="search" className="min-w-0 flex-1 basis-40" aria-label={t("meetings.filterConnections")}
            placeholder={t("meetings.filterConnections")} value={filter}
            onChange={e => { setFilter(e.target.value); setPage(0); }} />
          {pageCount > 1 && (
            <nav aria-label={t("meetings.connectionPages")} className="flex items-center gap-2 text-sm">
              <Button size="sm" variant="ghost" disabled={!page} onClick={() => setPage(page - 1)}>{t("meetings.previous")}</Button>
              <span>{t("meetings.page", { page: page + 1 })}</span>
              <Button size="sm" variant="ghost" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>{t("meetings.next")}</Button>
            </nav>
          )}
        </div>
      )}
      <List empty={!matching.length && t(!connections.length
        ? exists ? "meetings.noConnections" : "meetings.noNodeRoom"
        : "meetings.noMatchingConnections")}>
        {matching.slice(page * pageSize, (page + 1) * pageSize).map((c) => (
          <ListItem key={c.identity} className="flex-wrap">
            <span className="break-all font-medium">{c.identity}</span>
            <div className="flex flex-wrap gap-1">
              {c.published === null
                ? t("meetings.unreported")
                : sourceKeys.some((k) => c.published?.[k])
                  ? sourceKeys
                      .filter((k) => c.published?.[k])
                      .map((k) => {
                        const Icon = sources[k];
                        return (
                          <Badge variant="secondary" key={k}>
                            <Icon />
                            {t(`meetings.${k}` as const)}
                          </Badge>
                        );
                      })
                  : t("meetings.listening")}
            </div>
            {!!c.subscriptions?.length && <Subscriptions identity={c.identity} items={c.subscriptions} />}
          </ListItem>
        ))}
      </List>
    </>
  );
});

function RoomDetails({
  room,
  app,
  scope,
  cache,
  api,
  trigger,
}: Access & { room: Room; trigger: RefObject<HTMLButtonElement | null> }) {
  const { t, i18n } = useTranslation();
  const rtcNode = safeRtcAlias(room.rtcNode);
  const live = useQuery(
    {
      queryKey: ["presence", scope, app, room.id],
      enabled: room.status === "open",
      staleTime: 0,
      queryFn: async (): Promise<Presence | UnavailableRoom> => {
        try {
          return await api<Presence>(
            "/v1/admin/sessions/" + room.id + "/presence?" + new URLSearchParams({ app_id: app }),
          );
        } catch (err) {
          // Replace the cached identities when access or the room is gone.
          if (err instanceof ServiceResponseError) {
            if (err.status === 410) return { reason: "meetings.closedHint" };
            if ([401, 403, 404].includes(err.status)) return { reason: "meetings.lostAccess" };
          }
          throw err;
        }
      },
    },
    cache,
  );
  const date = (value: string) => new Date(value).toLocaleString(i18n.language);
  const failure = live.error instanceof ServiceResponseError ? live.error.status : undefined;
  const snapshot =
    live.data && "connections" in live.data && (!live.isError || failure === 503) ? live.data : undefined;
  const notice =
    live.data && "reason" in live.data ? live.data.reason : live.isError ? "meetings.unknown" : undefined;
  return (
    <DialogContent finalFocus={trigger} className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="break-words pr-8">{room.title || room.id}</DialogTitle>
        <DialogDescription>
          {t(`meetings.${room.kind}` as const)} · {t(`meetings.${room.status}` as const)} ·{" "}
          {t("meetings.capacity", { count: room.capacity })}
        </DialogDescription>
      </DialogHeader>
      <dl className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
        {[
          [t("meetings.id"), room.id],
          [t("meetings.createdAt"), date(room.createdAt)],
          room.endedAt
            ? [t("meetings.endedAt"), date(room.endedAt)]
            : [t("meetings.expiresAt"), date(room.expiresAt)],
          ...(rtcNode ? [["RTC", rtcNode]] : []),
        ].map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <RoomPeople room={room.id} {...{ app, scope, cache, api }} />
      {room.status === "open" ? (
        <Section
          title={t("meetings.presence")}
          description={t("meetings.snapshotHint")}
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={live.isFetching}
              onClick={() => void live.refetch()}
            >
              <RefreshCw />
              {t("meetings.sample")}
            </Button>
          }
          flush
        >
          {notice && (
            <div role="alert" className="px-4 pt-3 text-sm text-destructive">
              {t(notice)}
            </div>
          )}
          {snapshot ? (
            <>
              <p className="px-4 pt-3 text-xs text-muted-foreground">
                {t("meetings.sampleAt", {
                  time: date(snapshot.observedAt),
                  count: snapshot.connections.length,
                })}
              </p>
              <MediaConnections key={room.id} connections={snapshot.connections} exists={snapshot.exists} />
            </>
          ) : (
            live.isLoading && (
              <p role="status" className="px-4 py-3">
                {t("common.loading")}
              </p>
            )
          )}
        </Section>
      ) : (
        <p className="text-sm text-muted-foreground">{t("meetings.closedHint")}</p>
      )}
    </DialogContent>
  );
}

export function Rooms(access: Access & { user?: string }) {
  const { t, i18n } = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  const [kind, setKind] = useState("allKinds"),
    [status, setStatus] = useState("allStates"),
    [draft, setDraft] = useState(""),
    [search, setSearch] = useState("");
  const [pages, setPages] = useState([""]),
    [selected, select] = useState<string | null>(null);
  const before = pages.at(-1)!,
    { app, scope, api, cache } = access;
  const query = useQuery(
    {
      queryKey: ["rooms", scope, app, access.user ?? "", kind, status, search, before],
      queryFn: () => {
        const params = new URLSearchParams({ app_id: app });
        if (kind !== "allKinds") params.set("kind", kind);
        if (status !== "allStates") params.set("status", status);
        if (search) params.set("q", search);
        if (before) params.set("before", before);
        const base = access.user ? "/v1/admin/users/" + encodeURIComponent(access.user) : "/v1/admin";
        return api<Page>(base + "/sessions?" + params);
      },
    },
    cache,
  );
  const reset = () => {
    setPages([""]);
    select(null);
  };
  const options = (keys: (Kind | Room["status"] | "allKinds" | "allStates")[]) =>
    keys.map((value) => ({
      value,
      icon: {
        allKinds: <LayoutGrid />,
        guest: <UserRound />,
        audio: <Headphones />,
        video: <Video />,
        allStates: <CircleDashed />,
        open: <Radio />,
        ended: <PhoneOff />,
        expired: <CalendarX />,
      }[value],
      label: t(`meetings.${value}` as const),
    }));
  const filtered = kind !== "allKinds" || status !== "allStates" || !!search;
  const rows = query.data?.sessions ?? [],
    room = rows.find((s) => s.id === selected);
  return (
    <Section
      title={t(access.user ? "meetings.userRooms" : "meetings.rooms")}
      description={t(access.user ? "meetings.userHint" : "meetings.historyHint")}
      flush
    >
      <form
        className="grid gap-2 px-4 pt-4 sm:flex sm:flex-wrap sm:items-center sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(draft.trim());
          reset();
        }}
      >
        <div className="flex min-w-0 flex-1 gap-2 sm:min-w-52">
          <Input
            type="search"
            maxLength={128}
            aria-label={t("meetings.search")}
            placeholder={t("meetings.search")}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" variant="outline" aria-label={t("meetings.find")}>
            <Search />
          </Button>
        </div>
        <SelectDropdown
          aria-label={t("meetings.type")}
          className="sm:w-auto"
          items={options(["allKinds", "guest", "audio", "video"])}
          value={kind}
          onChange={(v) => {
            setKind(v);
            reset();
          }}
        />
        <SelectDropdown
          aria-label={t("meetings.state")}
          className="sm:w-auto"
          items={options(["allStates", "open", "ended", "expired"])}
          value={status}
          onChange={(v) => {
            setStatus(v);
            reset();
          }}
        />
        {(filtered || draft) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setKind("allKinds");
              setStatus("allStates");
              setDraft("");
              setSearch("");
              reset();
            }}
          >
            {t("meetings.clear")}
          </Button>
        )}
      </form>
      {query.error ? (
        <ErrorAlert error={query.error} />
      ) : (
        <List
          loading={query.isLoading}
          empty={
            !rows.length &&
            t(
              filtered || before
                ? "meetings.noMatches"
                : access.user
                  ? "meetings.noUserRooms"
                  : "meetings.empty",
            )
          }
        >
          {rows.map((s) => {
            const Icon = icons[s.kind];
            const rtcNode = safeRtcAlias(s.rtcNode);
            return (
              <ListItem key={s.id}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <Button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        trigger.current = event.currentTarget;
                        select(s.id);
                      }}
                      variant="link"
                      size="xs"
                      className="h-auto p-0 break-words text-left font-medium"
                    >
                      {s.title || s.id}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      {t(`meetings.${s.kind}` as const)} · {t("meetings.capacity", { count: s.capacity })} ·{" "}
                      <time dateTime={s.createdAt}>
                        {new Date(s.createdAt).toLocaleString(i18n.language)}
                      </time>
                      {rtcNode && <> · RTC {rtcNode}</>}
                    </p>
                  </div>
                </div>
                <Badge variant={s.status === "open" ? "success" : "secondary"}>
                  {t(`meetings.${s.status}` as const)}
                </Badge>
              </ListItem>
            );
          })}
        </List>
      )}
      {(before || query.data?.next) && (
        <div className="flex items-center justify-end gap-2 border-t px-4 py-2 text-sm">
          <Button
            variant="ghost"
            size="sm"
            disabled={!before}
            onClick={() => setPages((p) => p.slice(0, -1))}
          >
            <ArrowLeft />
            {t("meetings.previous")}
          </Button>
          <span>{t("meetings.page", { page: pages.length })}</span>
          <Button
            variant="ghost"
            size="sm"
            disabled={!query.data?.next || query.isError}
            onClick={() => setPages([...pages, query.data!.next])}
          >
            {t("meetings.next")}
            <ArrowRight />
          </Button>
        </div>
      )}
      <Dialog
        open={!!room && !query.error}
        onOpenChange={(open) => {
          if (!open) select(null);
        }}
      >
        {room && !query.error && <RoomDetails room={room} trigger={trigger} {...access} />}
      </Dialog>
    </Section>
  );
}
