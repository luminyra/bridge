import { useHost } from "@luminyra/console/embed";
import { stateIcon } from "@luminyra/console/option-icons";
import { Name } from "@luminyra/console/plain-text";
import { Alert, AlertDescription, AlertTitle } from "@luminyra/console/ui/alert";
import { Badge } from "@luminyra/console/ui/badge";
import { Button } from "@luminyra/console/ui/button";
import { Disclosure } from "@luminyra/console/ui/disclosure";
import { Input } from "@luminyra/console/ui/input";
import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { ArrowLeft, Download, EyeOff, FileCode, RefreshCw, TriangleAlert } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { segment, type AppSubmission, type PublisherInfo, type SubmissionFile, type Version } from "./api";
import { beginning, compare, fileChanges, fileSize, hosts, isScript, picture, readContents, type Content, type Contents, type FileChange } from "./content";
import { State, date, useAction, useAPI, usePages, useRead, useText, panel, row, muted } from "./shared";
import { Warnings, Written } from "./written";

const reviews = {
  PENDING: ["待审核", "Pending", "warning"],
  APPROVED: ["已批准", "Approved", "success"],
  REJECTED: ["已拒绝", "Rejected", "destructive"],
  WITHDRAWN: ["已撤回", "Withdrawn", "secondary"],
} as const;

function ReviewState({ review }: { review: string }) {
  const t = useText(), known = reviews[review.replace("REVIEW_", "") as keyof typeof reviews];
  return known ? <Badge variant={known[2]}>{t(known[0], known[1])}</Badge> : <Badge variant="secondary">{review}</Badge>;
}

// Origin says whose a plugin is. Official is the app's own, which being
// verified never makes of a community publisher.
export function Origin({ of: p }: { of: Pick<PublisherInfo, "official" | "verified"> }) {
  const t = useText();
  return p.official ? <Badge variant="success">{t("官方", "Official")}</Badge> : (
    <>
      <Badge variant="outline">{t("社区", "Community")}</Badge>
      {p.verified && <Badge variant="outline">{t("已认证", "Verified")}</Badge>}
    </>
  );
}

export function ScriptsBadge({ count }: { count?: number }) {
  const t = useText();
  return <Badge variant="warning">{count === undefined ? t("含脚本", "Has scripts") : t(`${count} 个脚本`, count === 1 ? "1 script" : `${count} scripts`)}</Badge>;
}

export function Icon({ icon }: { icon?: string }) {
  const src = picture(icon);
  return src ? <img src={src} alt="" className="size-10 shrink-0 rounded-lg border object-cover" /> : null;
}

export const submissionAddress = (base: string, plugin: string, version: string, state = "") =>
  base + "/submissions?" + new URLSearchParams({ ...(state && { state }), plugin, version });

export function Submissions({ search }: { search: string }) {
  const t = useText(), host = useHost()!;
  const params = new URLSearchParams(search);
  const plugin = params.get("plugin") ?? "", version = params.get("version") ?? "";
  const requested = params.get("state") ?? "";
  const state = Object.hasOwn(reviews, requested) || requested === "all" ? requested : "PENDING";
  const list = host.base + "/submissions" + (state === "PENDING" ? "" : "?state=" + state);
  // An address that names no plugin or version is the list's.
  if ([plugin, version].every((id) => !/^\.{0,2}$/.test(id)))
    return (
      <>
        <div>
          <Button size="sm" variant="ghost" onClick={() => host.history.push(list)}><ArrowLeft />{t("返回列表", "Back to the list")}</Button>
        </div>
        <Detail key={plugin + "@" + version} plugin={plugin} version={version} />
      </>
    );
  return (
    <>
      <div className={row} role="group" aria-label={t("审核状态", "Review state")}>
        {[...Object.entries(reviews).map(([key, [zh, en]]) => [key, t(zh, en)]), ["all", t("全部", "All")]].map(([key, label]) => (
          <Button key={key} size="sm" variant={state === key ? "secondary" : "ghost"} aria-pressed={state === key}
            onClick={() => host.history.push(host.base + "/submissions" + (key === "PENDING" ? "" : "?state=" + key))}>
            {stateIcon(key)}{label}
          </Button>
        ))}
      </div>
      <Queue key={state} state={state} />
    </>
  );
}

function Queue({ state }: { state: string }) {
  const t = useText(), host = useHost()!;
  const { query, pager } = usePages<{ submissions?: AppSubmission[] }>("console/app/submissions" + (state === "all" ? "" : "?review=REVIEW_" + state));
  const items = query.data?.submissions ?? [];
  return (
    <>
      <State query={query} empty={!items.length} />
      {items.map(({ plugin: p, version: v }) => (
        <section key={v.pluginId + "@" + v.version} className={panel}>
          <div className={row}>
            <Icon icon={p.icon} />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold"><Name>{p.name}</Name></h2>
              <p className={muted}>{p.id} · {v.version}</p>
            </div>
            <ReviewState review={v.review} />
          </div>
          <p className="text-muted-foreground"><Name>{p.summary}</Name></p>
          <div className={row + " border-t pt-3"}>
            {v.publisher && <><span><Name>{v.publisher.name}</Name></span><Origin of={v.publisher} /></>}
            {v.hasScripts && <ScriptsBadge />}
            {p.suspended && <Badge variant="destructive">{t("已停用", "Suspended")}</Badge>}
            <span className={muted}>{date(v.submitTime ?? "")}</span>
            <Button className="ml-auto" size="sm" variant="outline" aria-label={t("查看", "View") + " " + p.id + " " + v.version}
              onClick={() => host.history.push(submissionAddress(host.base, p.id, v.version, state === "PENDING" ? "" : state))}>
              {t("查看", "View")}
            </Button>
          </div>
        </section>
      ))}
      {pager}
    </>
  );
}

function Detail({ plugin, version }: { plugin: string; version: string }) {
  const query = useRead<AppSubmission>(`console/app/submissions/${segment(plugin)}/versions/${segment(version)}`);
  return (
    <>
      <State query={query} />
      {/* What was looked at is one digest. Another one starts over. */}
      {query.data && <Reviewed key={query.data.version.digest} item={query.data} />}
    </>
  );
}

function Reviewed({ item }: { item: AppSubmission }) {
  const t = useText(), api = useAPI(), { ask, run, busy, feedback } = useAction();
  const { plugin: p, version: v, previous } = item;
  const [note, setNote] = useState("");
  const path = `console/app/submissions/${segment(v.pluginId)}/versions/`;
  const files = useQuery({
    queryKey: ["submission-files", v.pluginId, v.version, v.digest, previous?.version, previous?.digest],
    queryFn: ({ signal }) => readContents(item, (version, file) =>
      api.request<SubmissionFile>(path + segment(version) + "/file?path=" + encodeURIComponent(file), "GET", undefined, signal)),
    // The files of a version never change, until withdrawing deletes them.
    staleTime: "static",
    enabled: v.review !== "REVIEW_WITHDRAWN",
  }, api.client);
  const scripts = v.files?.filter((f) => isScript(f.path)) ?? [];
  // Somewhere else it may be drawn all the same.
  const unseen = !!p.icon && !picture(p.icon);
  const pending = v.review === "REVIEW_PENDING", approved = v.review === "REVIEW_APPROVED";
  const named = ` · ${v.pluginId} ${v.version}`;
  const review = (approve: boolean) => {
    const save = async () => {
      await api.request<Version>(path + segment(v.version) + ":review", "POST", { review: approve ? "REVIEW_APPROVED" : "REVIEW_REJECTED", note: note.trim(), digest: v.digest, expectedReview: v.review });
      setNote("");
    };
    const done = approve ? t("已批准", "Approved") : t("已拒绝", "Rejected");
    if (approve)
      ask(v.hasScripts
        ? t(`此版本含 ${scripts.length} 个脚本，批准后会在使用者那里运行。确认已读过每个脚本？`, `This version has ${scripts.length} script${scripts.length === 1 ? "" : "s"}, which run for everyone who uses it. Have you read each of them?`) + named
        : t("批准后，此版本会向应用的用户提供。确认批准？", "Once approved, this version is offered to the app's users. Approve it?") + named,
      v.hasScripts ? t("批准含脚本的版本", "Approve with scripts") : t("批准版本", "Approve version"), save, done);
    else if (approved)
      ask(t("此版本已批准，拒绝后，使用它的安装会立即无法使用。确认拒绝？", "This version is approved. Installs that use it stop working at once. Reject it?") + named, t("拒绝", "Reject"), save, done);
    else void run(save, done);
  };
  return (
    <>
      <section className={panel}>
        <div className={row}>
          <Icon icon={p.icon} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold"><Name>{p.name}</Name></h2>
            <p className={muted}>{v.pluginId} · {v.version}</p>
          </div>
          {p.suspended && <Badge variant="destructive">{t("已停用", "Suspended")}</Badge>}
          <ReviewState review={v.review} />
        </div>
        {v.publisher && (
          <div className={row}>
            <span className={muted}>{t("提供方", "Publisher")}</span>
            <span><Name>{v.publisher.name}</Name></span>
            <Origin of={v.publisher} />
            <span className={muted}>{v.publisher.id}</span>
          </div>
        )}
        <div className="grid gap-2">
          <h3 className={muted}>{t("简介", "Summary")}</h3>
          <Written text={p.summary} label={t("简介", "Summary")} />
        </div>
        {v.releaseNote && (
          <div className="grid gap-2">
            <h3 className={muted}>{t("更新说明", "Release note")}</h3>
            <Written text={v.releaseNote} label={t("更新说明", "Release note")} />
          </div>
        )}
        {v.reviewNote && (
          <div className="grid gap-2">
            <h3 className={muted}>{t("审核意见", "Review note")} · {date(v.reviewTime ?? "")}</h3>
            <Written text={v.reviewNote} label={t("审核意见", "Review note")} />
          </div>
        )}
      </section>
      {v.hasScripts && (
        <Alert role="alert" className="border-warning/40 bg-waiting-wash">
          <FileCode />
          <AlertTitle>{t(`此版本含 ${scripts.length} 个脚本`, `This version has ${scripts.length} script${scripts.length === 1 ? "" : "s"}`)}</AlertTitle>
          <AlertDescription>
            {previous && !previous.hasScripts && <p>{t("上一个已批准的版本没有脚本。", "The approved version before it had none.")}</p>}
            <ul>{scripts.map((f) => <li key={f.path}><Name>{f.path}</Name></li>)}</ul>
          </AlertDescription>
        </Alert>
      )}
      {unseen && (
        <Alert role="alert">
          <TriangleAlert />
          <AlertTitle>{t("图标无法显示，不能批准", "The icon cannot be shown, so this version cannot be approved")}</AlertTitle>
          <AlertDescription>{t("它不是内嵌的 PNG 或 WebP 图片，使用者看到的可能与这里不同。", "It is not an embedded PNG or WebP image. Users might see something that is not shown here.")}</AlertDescription>
        </Alert>
      )}
      {v.review === "REVIEW_WITHDRAWN" ? <p className={muted}>{t("此版本已撤回，文件已删除。", "This version was withdrawn and its files are deleted.")}</p> : <State query={files} />}
      {files.error && (
        <div>
          <Button size="sm" variant="outline" onClick={() => void files.refetch()}><RefreshCw />{t("重新读取文件", "Read the files again")}</Button>
        </div>
      )}
      {files.data && <Files item={item} contents={files.data} />}
      {(pending || approved) && (
        <section className={panel} aria-label={t("审核", "Review")}>
          <label>
            {t("审核意见", "Review note")} <span className={muted}>{t("提供方会看到，拒绝时必填", "The publisher sees it. Needed to reject.")}</span>
            <Input className="mt-2" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className={row}>
            <span className={muted}>{t("审核对象", "Reviewing")} <code>{v.digest}</code></span>
            <Button className="ml-auto" variant="destructive" disabled={busy || !note.trim()} onClick={() => review(false)}>{t("拒绝", "Reject")}</Button>
            {pending && <Button disabled={busy || !files.data || unseen} onClick={() => review(true)}>{t("批准版本", "Approve version")}</Button>}
          </div>
        </section>
      )}
      {feedback}
    </>
  );
}

function Files({ item: { version: v, previous }, contents }: { item: AppSubmission; contents: Contents }) {
  const t = useText();
  const changes = useMemo(() => fileChanges(v.files, previous?.files), [v, previous]);
  const named = useMemo(() => hosts([...contents.now.values()].map((c) => c.text)), [contents]);
  const count = (change: FileChange["change"]) => changes.filter((f) => f.change === change).length;
  const hidden = [...contents.now].filter(([, c]) => c.hidden > 0);
  const turned = [...contents.now].filter(([, c]) => c.turns);
  const total = v.files?.reduce((sum, f) => sum + f.size, 0) ?? 0;
  const facts: [string, ReactNode][] = [
    [t("自动检查", "Automatic checks"), t("提交时已通过", "Passed when submitted")],
    [t("文件", "Files"), t(`${v.files?.length ?? 0} 个，共 ${fileSize(total)}`, `${v.files?.length ?? 0}, ${fileSize(total)} in all`)],
    [t("脚本", "Scripts"), v.files?.filter((f) => isScript(f.path)).length || t("无", "None")],
    [t("不可见字符", "Characters that do not show"), hidden.length
      ? <Names of={hidden.map(([path, c]) => `${path} (${c.hidden})`)} /> : t("无", "None")],
    ...(turned.length ? [[t("从右到左的文字", "Right-to-left text"), <Names key="turned" of={turned.map(([path]) => path)} />] as [string, ReactNode]] : []),
    [t("提到的网址", "Web addresses named"), named.length ? <Names of={named} /> : t("无", "None")],
    [t("提交时间", "Submitted"), date(v.submitTime ?? "")],
  ];
  return (
    <>
      <section className={panel} aria-label={t("自动核对结果", "Automatic facts")}>
        <h2 className="font-semibold">{t("自动核对结果", "Automatic facts")}</h2>
        {hidden.length > 0 && (
          <Alert role="alert" className="border-warning/40 bg-waiting-wash">
            <EyeOff />
            <AlertTitle>{t(`${hidden.length} 个文件含不可见字符`, hidden.length === 1 ? "1 file has characters that do not show" : `${hidden.length} files have characters that do not show`)}</AlertTitle>
            <AlertDescription>{t("它们可能藏有只有程序能读到的内容。打开文件可看到每个字符的编号和位置。", "They can carry a message that only a program reads. Open the files to see each one named in its place.")}</AlertDescription>
          </Alert>
        )}
        <dl className="grid gap-2 rounded-lg bg-muted/60 p-3 text-sm wrap-anywhere">
          {facts.map(([label, fact]) => (
            <div key={label} className="grid gap-x-3 sm:grid-cols-[12rem_1fr]">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{fact}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={panel} aria-label={t("文件内容", "File contents")}>
        <div className={row}>
          <h2 className="font-semibold">{previous ? t(`与已批准的 ${previous.version} 比较`, `Compared with approved ${previous.version}`) : t("文件内容", "File contents")}</h2>
          <span className={cn(muted, "ml-auto")}>
            {previous
              ? t(`新增 ${count("added")} · 修改 ${count("changed")} · 移除 ${count("removed")} · 未变 ${count("same")}`, `${count("added")} added · ${count("changed")} changed · ${count("removed")} removed · ${count("same")} unchanged`)
              : t("没有更早的已批准版本", "No approved version before it")}
          </span>
        </div>
        <div className="grid gap-3">
          {/* The first few that differ are open, the scripts among them. */}
          {changes.map((f, i) => <File key={f.path} file={f} now={contents.now.get(f.path)} before={contents.before.get(f.path)} first={i < 10 && f.change !== "same"} compared={!!previous} />)}
        </div>
      </section>
    </>
  );
}

function Names({ of }: { of: string[] }) {
  const t = useText(), most = 20;
  return (
    <>
      {of.slice(0, most).map((name, i) => <Fragment key={name}>{i > 0 && t("、", ", ")}<Name>{name}</Name></Fragment>)}
      {of.length > most && t(` 等 ${of.length} 个`, ` and ${of.length - most} more`)}
    </>
  );
}

const changeNames = {
  added: ["新增", "Added", "success"],
  changed: ["有修改", "Changed", "warning"],
  removed: ["已移除", "Removed", "destructive"],
  same: ["未变", "Unchanged", "secondary"],
} as const;

function File({ file: f, now, before, first, compared }: { file: FileChange; now?: Content; before?: Content; first: boolean; compared: boolean }) {
  const t = useText(), [open, setOpen] = useState(first);
  const [zh, en, tone] = changeNames[f.change];
  const size = (f.now ?? f.before)!.size;
  return (
    <Disclosure className={cn("border p-3", isScript(f.path) && "border-warning/40")} open={open} onOpenChange={setOpen} summary={
      <span className={row}>
        <strong className="min-w-0 font-mono text-[13px] font-medium"><Name>{f.path}</Name></strong>
        {compared && <Badge variant={tone}>{t(zh, en)}</Badge>}
        {isScript(f.path) && <Badge variant="warning">{t("脚本", "Script")}</Badge>}
        {!!now?.hidden && <Badge variant="warning">{t(`${now.hidden} 个不可见字符`, `${now.hidden} not shown`)}</Badge>}
        <span className={muted}>{fileSize(size)}</span>
      </span>
    }>
      {open && (
        <div className="grid gap-3">
          {f.change === "changed" && now && before && !now.data && !before.data
            ? <Compared from={before.text} to={now.text} path={f.path} />
            : (
              <>
                {before && <Whole content={before} path={f.path} heading={t("之前", "Before")} />}
                {now && <Whole content={now} path={f.path} heading={before && t("现在", "Now")} />}
              </>
            )}
        </div>
      )}
    </Disclosure>
  );
}

// Whole shows a file as it is, a long text in parts.
function Whole({ content, path, heading }: { content: Content; path: string; heading?: string }) {
  const t = useText(), [most, setMost] = useState(50_000);
  const shown = beginning(content.text, most);
  return (
    <>
      {heading && <h3 className={muted}>{heading}</h3>}
      {content.data ? <Binary data={content.data} path={path} /> : content.text ? <Written tall text={shown} label={path} /> : <p className={muted}>{t("空文件", "An empty file")}</p>}
      {shown.length < content.text.length && (
        <div className={row}>
          <span role="status">{t(`只显示了前 ${shown.length} 个字符，共 ${content.text.length} 个`, `Only the first ${shown.length} of ${content.text.length} characters are shown`)}</span>
          <Button size="sm" variant="outline" onClick={() => setMost(most * 4)}>{t("显示更多", "Show more")}</Button>
        </div>
      )}
    </>
  );
}

const images: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

// Binary draws an image, and offers any other file to look at elsewhere.
function Binary({ data, path }: { data: string; path: string }) {
  const t = useText(), type = images[path.slice(path.lastIndexOf(".") + 1).toLowerCase()];
  const save = () => {
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = path.slice(path.lastIndexOf("/") + 1);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return type ? <img src={`data:${type};base64,${data}`} alt={path} className="max-h-96 max-w-full justify-self-start rounded-lg border" /> : (
    <div className={row}>
      <span className={muted}>{t("此文件不是文本，请下载后检查。它来自提交者，打开时请小心。", "This file is not text. Download it to look at it, and take care: the submitter made it.")}</span>
      <Button size="sm" variant="outline" onClick={save}><Download />{t("下载", "Download")}</Button>
    </div>
  );
}

const rows = 1000;

// Compared shows the lines that differ, with a few around them.
function Compared({ from, to, path }: { from: string; to: string; path: string }) {
  const t = useText(), [most, setMost] = useState(rows);
  const diff = useMemo(() => compare(from, to), [from, to]);
  const lines = useMemo(() => diff?.hunks.flatMap((h) => h.lines.map((line, i) => ({ ...line, gap: i === 0 }))) ?? [], [diff]);
  const [all, setAll] = useState(false);
  const whole = { data: "", hidden: 0, turns: false };
  if (!diff)
    return (
      <>
        <Alert role="alert"><TriangleAlert /><AlertTitle>{t("改动太多，无法逐行比较，下面是前后两份全文。", "Too much changed to compare line by line. Both texts follow whole.")}</AlertTitle></Alert>
        <Whole content={{ ...whole, text: from }} path={path} heading={t("之前", "Before")} />
        <Whole content={{ ...whole, text: to }} path={path} heading={t("现在", "Now")} />
      </>
    );
  const shown = lines.slice(0, most);
  return (
    <>
      <div className={row}>
        <span className="font-mono text-xs tabular-nums"><span className="text-diff-add-ink">+{diff.added}</span> <span className="text-diff-del-ink">−{diff.removed}</span></span>
        <Button size="sm" variant="ghost" className="ml-auto" aria-pressed={all} onClick={() => setAll(!all)}>{all ? t("只看改动", "Changes only") : t("查看全文", "Whole file")}</Button>
      </div>
      {all ? <Whole content={{ ...whole, text: to }} path={path} /> : !lines.length ? <p>{t("只有文件末尾的换行不同。", "Only the line end at the end of the file differs.")}</p> : (
        <>
          <Warnings text={shown.map((l) => l.text).join("\n")} />
          <div tabIndex={0} role="group" aria-label={t("改动", "Changes") + " · " + path} dir="ltr" className="max-h-[32rem] overflow-auto rounded-lg border bg-background py-2 font-mono text-[13px] leading-6 outline-ring focus-visible:outline-2">
            {shown.map((l, i) => (
              <Fragment key={i}>
                {l.gap && i > 0 && <div aria-hidden="true" className="px-3 text-muted-foreground select-none">⋯</div>}
                <div className={cn("flex gap-2 px-3", l.kind === "add" && "bg-diff-add", l.kind === "del" && "bg-diff-del")}>
                  <span aria-hidden="true" className="w-10 shrink-0 text-right text-muted-foreground select-none">{l.old}</span>
                  <span aria-hidden="true" className="w-10 shrink-0 text-right text-muted-foreground select-none">{l.new}</span>
                  <span className={cn("w-3 shrink-0 select-none", l.kind === "add" && "text-diff-add-ink", l.kind === "del" && "text-diff-del-ink")}>{l.kind === "add" ? "+" : l.kind === "del" ? "−" : ""}</span>
                  <span className="min-w-0 flex-1 wrap-anywhere whitespace-break-spaces"><Name>{l.text}</Name></span>
                </div>
              </Fragment>
            ))}
          </div>
          {shown.length < lines.length && (
            <div className={row}>
              <span role="status">{t(`只显示了前 ${shown.length} 行，共 ${lines.length} 行`, `Only the first ${shown.length} of ${lines.length} lines are shown`)}</span>
              <Button size="sm" variant="outline" onClick={() => setMost(most + rows)}>{t("显示更多", "Show more")}</Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
