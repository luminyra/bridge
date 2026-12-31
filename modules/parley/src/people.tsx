import { useState } from "react";
import { useMutation, useQuery, type QueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { Section } from "@luminyra/console/section";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { useWard } from "@/context/services";
import { useSession } from "@/context/session";
import { lookInPool, nameOf } from "@/lib/people";
import { asking } from "@/lib/ward-api";
import { ServiceResponseError, type Api } from "@/lib/service-client";

export type Access = { app: string; scope?: string; cache: QueryClient; api: Api };
type Person = { identity: string; owner: boolean; userId: string };
type People = { people: Person[]; canLink: boolean; more: boolean };

function linkError(status: number) {
  switch (status) {
    case 403: return "meetings.linkForbidden";
    case 404: return "meetings.linkMissing";
    case 409: return "meetings.linkConflict";
    case 503: return "meetings.linkUnavailable";
  }
}

function PersonRow({
  person,
  access,
  room,
  canLink,
}: {
  person: Person;
  access: Access;
  room: string;
  canLink: boolean;
}) {
  const { t } = useTranslation();
  const { config } = useSession();
  const ward = useWard();
  const { app, scope, cache, api } = access;
  // The link that is being changed: once somebody else has changed it, the
  // question asked of it is put away.
  const [edited, edit] = useState<string | null>(null),
    [draft, setDraft] = useState(""),
    [query, search] = useState("");
  const editing = edited === person.userId;
  const lookup = useQuery(
    {
      queryKey: ["ward-user-search", scope, app, query],
      enabled: !!ward && editing && !person.userId && !!query,
      queryFn: () => lookInPool(asking(config), app, query),
      gcTime: 0,
    },
    cache,
  );
  const change = useMutation(
    {
      mutationFn: (userId: string) =>
        api("/v1/admin/sessions/" + room + "/user-links?" + new URLSearchParams({ app_id: app }), {
          method: person.userId ? "DELETE" : "POST",
          body: { identity: person.identity, userId },
        }),
      onSuccess: () => {
        edit(null);
        search("");
        setDraft("");
      },
      // An app-wide identity link affects room rosters and this user's room history.
      onSettled: (_result, _error, userId) =>
        Promise.all([
          cache.invalidateQueries({ queryKey: ["roomPeople", scope, app] }),
          cache.invalidateQueries({ queryKey: ["rooms", scope, app, userId] }),
        ]),
    },
    cache,
  );
  const message = change.error instanceof ServiceResponseError && linkError(change.error.status);
  return (
    <li className="grid gap-2 border-b py-3 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="break-all font-medium">{person.identity}</span>
          <p className="text-xs text-muted-foreground">
            {t(person.owner ? "meetings.owner" : "meetings.member")} ·{" "}
            {t(person.userId ? "meetings.linked" : "meetings.unlinked")}
          </p>
          {person.userId && <p className="break-all text-xs text-muted-foreground">{person.userId}</p>}
        </div>
        {person.userId && (
          <Link
            className="text-sm text-link hover:underline"
            to="/people/$app/$user"
            params={{ app, user: person.userId }}
          >
            {t("meetings.profile")}
          </Link>
        )}
        {canLink && (person.userId || ward) && !editing && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              change.reset();
              edit(person.userId);
            }}
          >
            {t(person.userId ? "meetings.unlink" : "meetings.link")}
          </Button>
        )}
      </div>
      {editing && (
        <div className="grid gap-2 rounded-md bg-muted/40 p-3">
          {!person.userId ? (
            <>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  search(draft.trim());
                }}
              >
                <Input
                  className="min-w-0 flex-1"
                  aria-label={t("people.by")}
                  placeholder={t("people.by")}
                  value={draft}
                  maxLength={320}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    search("");
                  }}
                />
                <Button type="submit" size="sm" disabled={!draft.trim() || change.isPending}>
                  {t("meetings.findUser")}
                </Button>
              </form>
              {lookup.isFetching && <p role="status">{t("common.loading")}</p>}
              {lookup.error ? (
                <ErrorAlert error={lookup.error} />
              ) : (
                query &&
                lookup.data && (
                  <>
                    {lookup.data.length ? (
                      lookup.data.map((u) => (
                        <div key={u.userId} className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            {nameOf(u)}
                            <p className="break-all text-xs text-muted-foreground">{u.userId}</p>
                          </div>
                          <Button
                            size="sm"
                            disabled={change.isPending}
                            onClick={() => change.mutate(u.userId)}
                          >
                            {t("meetings.confirmLink")}
                          </Button>
                        </div>
                      ))
                    ) : (
                      <p>{t("people.none", { query })}</p>
                    )}
                  </>
                )
              )}
            </>
          ) : (
            <>
              <p className="break-words text-sm">
                {t("meetings.unlinkHint", { identity: person.identity, user: person.userId })}
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={change.isPending}
                onClick={() => change.mutate(person.userId)}
              >
                {t("meetings.confirmUnlink")}
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={change.isPending}
            onClick={() => {
              edit(null);
              search("");
              setDraft("");
              change.reset();
            }}
          >
            {t("meetings.cancel")}
          </Button>
        </div>
      )}
      {change.error && <ErrorAlert error={message ? t(message) : change.error} />}
    </li>
  );
}

export function RoomPeople({ room, ...access }: Access & { room: string }) {
  const { t } = useTranslation();
  const [offset, page] = useState(0);
  const { app, scope, cache, api } = access;
  const q = useQuery(
    {
      queryKey: ["roomPeople", scope, app, room, offset],
      staleTime: 0,
      queryFn: () =>
        api<People>(
          "/v1/admin/sessions/" +
            room +
            "/people?" +
            new URLSearchParams({ app_id: app, ...(offset ? { offset: String(offset) } : {}) }),
        ),
    },
    cache,
  );
  return (
    <Section title={t("meetings.people")} description={t("meetings.peopleHint")}>
      {q.error ? (
        <ErrorAlert error={q.error} />
      ) : q.data ? (
        <>
          {!q.data.canLink && <p className="text-sm text-muted-foreground">{t("meetings.linksReadOnly")}</p>}
          <ul>
            {q.data.people.map((p) => (
              <PersonRow
                key={p.identity}
                room={room}
                access={access}
                person={p}
                canLink={q.data.canLink}
              />
            ))}
          </ul>
          {(q.data.more || offset > 0) && (
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={!offset} onClick={() => page(offset - 20)}>
                {t("meetings.previous")}
              </Button>
              <Button size="sm" variant="ghost" disabled={!q.data.more} onClick={() => page(offset + 20)}>
                {t("meetings.next")}
              </Button>
            </div>
          )}
        </>
      ) : (
        <p role="status">{t("common.loading")}</p>
      )}
    </Section>
  );
}
