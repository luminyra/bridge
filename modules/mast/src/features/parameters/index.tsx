import { EmptyState } from "@luminyra/console/empty-state";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { List, ListItem, Section } from "@luminyra/console/section";
import { Badge } from "@luminyra/console/ui/badge";
import { Button } from "@luminyra/console/ui/button";
import { Input } from "@luminyra/console/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@luminyra/console/ui/input-group";
import { Skeleton } from "@luminyra/console/ui/skeleton";
import { Spinner } from "@luminyra/console/ui/spinner";
import { Switch } from "@luminyra/console/ui/switch";
import { Textarea } from "@luminyra/console/ui/textarea";
import { Unsaved } from "@luminyra/console/unsaved";
import { When } from "@luminyra/console/when";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowRight, FileDiff, Search, SlidersHorizontal } from "lucide-react";
import { type FormEvent, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ChangeBadge } from "@/components/badges";
import { Note } from "@/components/note";
import { PageHeader } from "@/components/page-header";
import { useSession } from "@/context/session";
import { standing } from "@/features/overview/waiting";
import { ApiError } from "@/lib/api";
import type { Change, Flag } from "@/lib/doc";
import { type Edit, goodParameter, groupByPrefix, matches, type Parameter, parameterOf, setParameters } from "@/lib/parameters";
import { editDraft, instancesQuery, type Workspace, workspaceQuery } from "@/lib/queries";
import { useScope } from "@/lib/scope";

interface Row extends Parameter {
  key: string;
  flag: Flag;
  // live is what it answers now, where that is one value too.
  live?: string;
  change?: Change;
}

// Parameters edits the flags that answer everybody alike, such as limits and
// switches, as one list of values. They are saved to the draft together. What
// is typed is of one environment alone, and goes with it.
export function Parameters() {
  const { app, env } = useScope();
  return <Page key={`${app}/${env}`} />;
}

function Page() {
  const { t } = useTranslation();
  const scope = useScope();
  const w = useQuery(workspaceQuery(scope));
  const changed = Object.keys(w.data?.changes ?? {}).length;
  return (
    <>
      <PageHeader title={t("nav.pages.parameters")} description={t("parameters.description")} />
      {changed > 0 && (
        <Note
          className="mb-6"
          action={
            <Button variant="outline" size="sm" nativeButton={false} render={<Link to={scope.to("draft")} />}>
              <FileDiff />
              {t("draft.review")}
            </Button>
          }
        >
          {t("draft.count", { count: changed })}
        </Note>
      )}
      {w.isError && (
        <div className="mb-4 flex flex-col items-start gap-3">
          <ErrorAlert error={w.error} />
          <Button variant="outline" size="sm" disabled={w.isFetching} onClick={() => void w.refetch()}>
            {w.isFetching && <Spinner />}
            {t("common.retry")}
          </Button>
        </div>
      )}
      {w.isPending && <Skeleton className="h-80 w-full rounded-xl" />}
      {w.data && <Values w={w.data} />}
    </>
  );
}

function Values({ w }: { w: Workspace }) {
  const { t } = useTranslation();
  const scope = useScope();
  const { can } = useSession();
  const form = useRef<HTMLFormElement>(null);
  const [looked, setLooked] = useState("");
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const rows = useMemo(
    () =>
      Object.entries(w.doc.flags).flatMap(([key, flag]): Row[] => {
        const parameter = parameterOf(flag);
        return parameter ? [{ key, flag, ...parameter, live: parameterOf(w.live.flags[key])?.value, change: w.changes[key] }] : [];
      }),
    [w],
  );
  const groups = useMemo(() => groupByPrefix(rows), [rows]);
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((r) => matches(looked, r.key, r.flag.description)) })).filter((g) => g.items.length > 0);
  const others = new Set([...Object.keys(w.doc.flags), ...Object.keys(w.live.flags)]).size - rows.length;

  // While something was typed a flag may have been killed, or given rules: what
  // was typed for it is shown, but cannot be saved.
  const open = new Map(rows.filter((r) => !r.flag.killed).map((r) => [r.key, r]));
  const edited = Object.keys(edits).filter((key) => open.has(key));
  const lost = Object.keys(edits).filter((key) => !open.has(key));
  const bad = edited.filter((key) => !goodParameter(open.get(key)!.type, edits[key].text));
  const dirty = edited.length + lost.length > 0;

  const edit = (row: Row, text: string | undefined) =>
    setEdits(({ [row.key]: was, ...rest }) => (text === undefined || text === row.value ? rest : { ...rest, [row.key]: { text, seen: was?.seen ?? row.value } }));
  const save = useMutation({
    // Each is saved over the value that the page shows beside it, and over no
    // other that somebody saved since.
    mutationFn: (sent: Record<string, Edit>) =>
      editDraft(scope, (doc) => {
        const { doc: next, moved } = setParameters(doc, sent);
        if (moved.length > 0) throw new ApiError(409, t("parameters.changedUnseen", { keys: moved.join(", ") }));
        return next;
      }),
    meta: { inline: true },
    onSuccess: (_done, sent) => {
      // What was typed meanwhile stays.
      setEdits((now) => Object.fromEntries(Object.entries(now).filter(([key, e]) => sent[key]?.text !== e.text)));
      toast.success(t("draft.savedTo"));
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending || edited.length === 0) return;
    if (bad.length > 0) {
      // The search may hide it.
      setLooked("");
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    save.mutate(Object.fromEntries(edited.map((key) => [key, { text: edits[key].text, seen: open.get(key)!.value }])));
  };

  const toFlags = (
    <Button variant="outline" size="sm" nativeButton={false} render={<Link to={scope.to("flags")} />}>
      {t("draft.toFlags")}
      <ArrowRight />
    </Button>
  );
  if (rows.length === 0 && !dirty) {
    return (
      <Section title={t("nav.pages.parameters")}>
        <div className="flex flex-col items-center pb-4">
          <EmptyState icon={SlidersHorizontal} className="pb-4">{t("parameters.empty")}</EmptyState>
          {toFlags}
        </div>
      </Section>
    );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <InputGroup role="search" className="h-9 sm:w-72">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput type="search" autoComplete="off" spellCheck={false} aria-label={t("parameters.search")} placeholder={t("parameters.search")} value={looked} onChange={(e) => setLooked(e.target.value)} />
        </InputGroup>
        <Live w={w} />
      </div>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Unsaved dirty={dirty} />
        {shown.map((g) => (
          <Section
            key={g.prefix}
            flush
            ariaLabel={g.prefix || t("parameters.ungrouped")}
            title={
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                {g.prefix ? <span className="font-mono text-[15px] break-all">{g.prefix}*</span> : t(groups.length > 1 ? "parameters.ungrouped" : "nav.pages.parameters")}
                <span className="text-sm font-normal text-muted-foreground tabular-nums">{t("parameters.count", { count: g.items.length })}</span>
              </span>
            }
          >
            <List>
              {g.items.map((r) => (
                <ParameterRow key={r.key} row={r} edit={edits[r.key]} editable={can("editor") && !r.flag.killed} onEdit={(text) => edit(r, text)} />
              ))}
            </List>
          </Section>
        ))}
        {shown.length === 0 && (
          <Section title={t("nav.pages.parameters")}>
            <div className="flex flex-col items-center pb-4">
              <EmptyState icon={Search} className="pb-4">{t("parameters.noMatch")}</EmptyState>
              <Button type="button" variant="outline" size="sm" onClick={() => setLooked("")}>
                {t("table.clearFilters")}
              </Button>
            </div>
          </Section>
        )}
        {others > 0 && (
          <p className="text-sm text-pretty text-muted-foreground">
            {t("parameters.others", { count: others })}{" "}
            <Link to={scope.to("flags")} className="text-link underline underline-offset-4">
              {t("draft.toFlags")}
            </Link>
          </p>
        )}
        {dirty && (
          <div className="sticky bottom-4 z-10 mb-8 flex flex-col gap-3 rounded-xl border bg-popover p-3 pl-5 shadow-lg">
            <ErrorAlert error={save.error} onDone={save.reset} />
            {lost.length > 0 && (
              <div role="alert" className="text-sm text-pretty text-warning">
                {t("parameters.lost")}
                <ul className="mt-1 max-h-32 overflow-y-auto font-mono text-[13px] break-all text-foreground">
                  {lost.map((key) => (
                    <li key={key}>
                      {key}: {edits[key].text}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span role="status" className={cn("mr-auto text-sm", bad.length > 0 ? "text-destructive" : "text-muted-foreground")}>
                {bad.length > 0 ? t("parameters.invalid", { count: bad.length }) : t("parameters.edited", { count: edited.length })}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => { setEdits({}); save.reset(); }}>
                  {t("common.discard")}
                </Button>
                <Button type="submit" disabled={save.isPending || edited.length === 0 || !can("editor")}>
                  {save.isPending && <Spinner />}
                  {t("draft.save")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </form>
    </>
  );
}

// Live says which release the values are live in, and how far it has come.
function Live({ w }: { w: Workspace }) {
  const { t } = useTranslation();
  const scope = useScope();
  const instances = useQuery(instancesQuery(scope)).data ?? [];
  const { current } = standing(w, instances).tally;
  if (w.active.version === 0) return <p className="text-sm text-muted-foreground">{t("overview.neverPublished")}</p>;
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
      {t("evaluate.live", { version: w.active.version })} · <When value={w.active.publishedAt ?? undefined} ago />
      {instances.length > 0 && (
        <>
          {" · "}
          <Link to={scope.to("instances")} className={cn("text-link", current < instances.length && "text-warning")}>
            {t("parameters.reached", { current, count: instances.length })}
          </Link>
        </>
      )}
    </p>
  );
}

// ParameterRow is one parameter: what it is for, its key, how the draft differs
// from what is live, and its value to change, or to read for who may not.
function ParameterRow({ row, edit, editable, onEdit }: { row: Row; edit?: Edit; editable: boolean; onEdit: (text: string | undefined) => void }) {
  const { t } = useTranslation();
  const scope = useScope();
  const id = useId();
  const { key, flag, type, value } = row;
  const text = edit?.text ?? value;
  const good = goodParameter(type, text);
  const say = (v: string) => (type === "bool" ? t(v === "true" ? "parameters.on" : "parameters.off") : v === "" ? t("parameters.blank") : v);
  const name = flag.description || key;
  const wide = type === "string";
  const Name = editable ? "label" : "span";
  return (
    <ListItem className={cn("items-start py-3", wide && "max-sm:flex-col max-sm:items-stretch")}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Name {...(editable && { htmlFor: id })} className={cn("w-fit font-medium text-pretty break-words", !flag.description && "font-mono text-[13px] break-all")}>
          {name}
        </Name>
        <div id={`${id}-about`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {flag.description && <span className="font-mono break-all">{key}</span>}
          {flag.killed && <Badge variant="destructive">{t("flags.killed")}</Badge>}
          <ChangeBadge change={row.change} />
          {row.change && row.live !== undefined && row.live !== value && <span className="line-clamp-2 break-all">{t("parameters.liveValue", { value: say(row.live) })}</span>}
          {edit && (
            <>
              <Badge variant="outline">{t("parameters.unsaved")}</Badge>
              <button type="button" aria-label={t("parameters.undoOne", { name })} className="cursor-pointer rounded-[3px] text-link outline-ring focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => onEdit(undefined)}>
                {t("parameters.undo")}
              </button>
            </>
          )}
        </div>
        {flag.killed && (
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            {t("parameters.killed")}{" "}
            <Link to={scope.to(`flags/${encodeURIComponent(key)}`)} className="text-link underline underline-offset-4">
              {t("overview.openFlag")}
            </Link>
          </p>
        )}
        {editable && !good && (
          <p id={`${id}-error`} className="mt-1 text-xs text-destructive">
            {t(type === "float" ? "parameters.badFloat" : /^-?\d+$/.test(text.trim()) ? "parameters.badRange" : "parameters.badInt")}
          </p>
        )}
        {editable && edit && edit.seen !== value && <p role="alert" className="mt-1 text-xs text-warning">{t("parameters.changedMeanwhile", { value: say(value) })}</p>}
      </div>
      {editable ? (
        <div className={cn("flex shrink-0 justify-end", wide ? "w-full sm:w-72" : "w-28 sm:w-40")}>
          <Control id={id} type={type} text={text} good={good} onEdit={onEdit} onLeave={() => good && type !== "string" && Number(text) === Number(value) && onEdit(undefined)} />
        </div>
      ) : (
        <span className={cn("min-w-0 text-right break-words whitespace-pre-wrap tabular-nums", wide ? "max-sm:text-left sm:max-w-72" : "shrink-0", type !== "bool" && value !== "" && "font-mono text-[13px]", (flag.killed || value === "") && "text-muted-foreground")}>{say(value)}</span>
      )}
    </ListItem>
  );
}

function Control({ id, type, text, good, onEdit, onLeave }: { id: string; type: Row["type"]; text: string; good: boolean; onEdit: (text: string) => void; onLeave: () => void }) {
  const { t } = useTranslation();
  // A line of text would lose its breaks in an Input. Which of the two it is
  // stays while it is typed in.
  const [lines] = useState(type === "string" && (text.includes("\n") || text.length > 60));
  const about = `${id}-about`;
  if (type === "bool") {
    return (
      <span className="flex min-h-6 items-center gap-2">
        <span className="text-muted-foreground" aria-hidden="true">{t(text === "true" ? "parameters.on" : "parameters.off")}</span>
        <Switch id={id} aria-describedby={about} checked={text === "true"} onCheckedChange={(on) => onEdit(String(on))} />
      </span>
    );
  }
  const props = { id, value: text, spellCheck: false, autoComplete: "off", "aria-invalid": !good, "aria-describedby": good ? about : `${id}-error ${about}` };
  if (lines) return <Textarea {...props} onChange={(e) => onEdit(e.target.value)} className="max-h-60 min-h-10 font-mono text-[13px]" />;
  return (
    <Input
      {...props}
      // The keys of a phone for numbers have no minus.
      inputMode={type === "string" || text.startsWith("-") ? undefined : type === "int" ? "numeric" : "decimal"}
      onChange={(e) => onEdit(e.target.value)}
      onBlur={onLeave}
      className={cn("h-9 font-mono text-[13px]", type !== "string" && "text-right tabular-nums")}
    />
  );
}
