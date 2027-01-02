import { useHost } from "@luminyra/console/embed";
import { stateIcon } from "@luminyra/console/option-icons";
import { Name } from "@luminyra/console/plain-text";
import { Alert, AlertDescription, AlertTitle } from "@luminyra/console/ui/alert";
import { Badge } from "@luminyra/console/ui/badge";
import { Button } from "@luminyra/console/ui/button";
import { Checkbox } from "@luminyra/console/ui/checkbox";
import { Input } from "@luminyra/console/ui/input";
import { Textarea } from "@luminyra/console/ui/textarea";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { BerthError, segment, type AppSubmission, type Finding, type MarketSettings, type Plugin, type Publisher, type Report, type Version } from "./api";
import { entries, picture } from "./content";
import { State, date, dataURL, useAction, useAPI, usePages, useRead, useText, panel, row, muted } from "./shared";
import { Icon, Origin, ScriptsBadge, submissionAddress } from "./submissions";
import { Written } from "./written";

type Action = ReturnType<typeof useAction>;

// Suspension stops something for everybody, or lifts that, and keeps why.
function Suspension({ suspended, warning, action, save }: { suspended: boolean; warning: string; action: Action; save: (suspended: boolean, reason: string) => Promise<unknown> }) {
  const t = useText(), [reason, setReason] = useState("");
  const change = async () => {
    const said = await save(!suspended, reason.trim());
    setReason("");
    return said;
  };
  return (
    <>
      <Input className="min-w-40 flex-1" value={reason} onChange={(e) => setReason(e.target.value)}
        aria-label={suspended ? t("恢复理由", "Reason for restoring") : t("停用理由", "Reason for suspending")}
        placeholder={suspended ? t("恢复理由", "Reason for restoring") : t("停用理由", "Reason for suspending")} />
      {suspended ? (
        <Button size="sm" variant="outline" disabled={action.busy || !reason.trim()} onClick={() => void action.run(change, t("已恢复", "Restored"))}>{t("恢复", "Restore")}</Button>
      ) : (
        <Button size="sm" variant="destructive" disabled={action.busy || !reason.trim()} onClick={() => action.ask(warning, t("停用", "Suspend"), change, t("已停用", "Suspended"))}>{t("停用", "Suspend")}</Button>
      )}
    </>
  );
}

export function Publishers() {
  const t = useText(), api = useAPI(), action = useAction();
  const { query, pager } = usePages<{ publishers?: Publisher[] }>("console/app/publishers");
  const items = query.data?.publishers ?? [];
  const update = (p: Publisher, patch: { verified?: boolean; expectedName?: string; suspended?: boolean; reason?: string }) =>
    api.request<Publisher>("console/app/publishers/" + segment(p.id), "PATCH", patch);
  return (
    <>
      {action.feedback}
      <State query={query} empty={!items.length} />
      {items.map((p) => (
        <section key={p.id} className={panel}>
          <div className={row}>
            <h2 className="text-base font-semibold"><Name>{p.name}</Name></h2>
            <Origin of={p} />
            {p.suspended && <Badge variant="destructive">{t("已停用", "Suspended")}</Badge>}
            <span className={muted + " ml-auto"}>{date(p.createTime)}</span>
          </div>
          <p className={muted}>{p.id}{p.userId && <> · {t("用户", "User")} {p.userId}</>}</p>
          {!p.official && (
            <div className={row}>
              <Suspension suspended={p.suspended} action={action} save={(suspended, reason) => update(p, { suspended, reason })}
                warning={t("停用后，此提供方不能再投稿，它的所有插件会立即无法安装和使用。确认停用？", "It can no longer submit, and nobody can install or use any of its plugins. Suspend it?") + " · " + p.id} />
              {p.verified ? (
                <Button size="sm" variant="outline" disabled={action.busy} onClick={() => void action.run(() => update(p, { verified: false }), t("已取消认证", "No longer verified"))}>{t("取消认证", "Remove verification")}</Button>
              ) : (
                <Button size="sm" variant="outline" disabled={action.busy} onClick={() => action.ask(
                  t("认证表示你已核实对方身份。认证后，此提供方可以提交含脚本的插件，每个版本仍需审核。确认认证？", "Verifying says that you know who this is. It may then submit plugins with scripts; each version is still reviewed. Verify it?") + " · " + p.id,
                  t("认证", "Verify"), () => update(p, { verified: true, expectedName: p.name }), t("已认证", "Verified"))}>{t("认证", "Verify")}</Button>
              )}
            </div>
          )}
        </section>
      ))}
      {pager}
    </>
  );
}

export function Listed() {
  const t = useText(), api = useAPI(), host = useHost()!, action = useAction();
  const { query, pager } = usePages<{ submissions?: AppSubmission[] }>("console/app/submissions?review=REVIEW_APPROVED");
  // Of the approved versions, the newest is the one on offer.
  const items = query.data?.submissions?.filter(({ plugin: p, version: v }) => !p.latestVersion || p.latestVersion === v.version) ?? [];
  const suspend = async (id: string, suspended: boolean, reason: string) => {
    const plugin = await api.request<Plugin>("console/app/content/" + segment(id) + ":suspend", "POST", { suspended, reason });
    if (!suspended && plugin.suspended) return t("已恢复插件，但提供方仍被停用，因此还不能使用", "Restored, but its publisher is still suspended, so it stays out of use");
  };
  return (
    <>
      {action.feedback}
      <State query={query} empty={!items.length} />
      {items.map(({ plugin: p, version: v }) => (
        <section key={p.id + "@" + v.version} className={panel}>
          <div className={row}>
            <Icon icon={p.icon} />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold"><Name>{p.name}</Name></h2>
              <p className={muted}>{p.id} · {v.version}</p>
            </div>
            {p.suspended && <Badge variant="destructive">{t("已停用", "Suspended")}</Badge>}
          </div>
          <div className={row}>
            {v.publisher && <><span><Name>{v.publisher.name}</Name></span><Origin of={v.publisher} /></>}
            {v.hasScripts && <ScriptsBadge />}
            <span className={muted}>{t("批准于", "Approved")} {date(v.reviewTime ?? "")}</span>
          </div>
          <div className={row}>
            <Suspension suspended={!!p.suspended} action={action} save={(suspended, reason) => suspend(p.id, suspended, reason)}
              warning={t("停用后，此插件会立即无法安装和使用，理由会告知提供方。确认停用？", "Nobody can install or use this plugin any more, and its publisher is told why. Suspend it?") + " · " + p.id} />
            <Button size="sm" variant="outline" aria-label={t("查看文件", "View files") + " " + p.id} onClick={() => host.history.push(submissionAddress(host.base, p.id, v.version, "APPROVED"))}>{t("查看文件", "View files")}</Button>
          </div>
        </section>
      ))}
      {pager}
    </>
  );
}

const reasons: Record<string, readonly [string, string]> = {
  malicious: ["恶意内容", "Malicious"],
  privacy: ["侵犯隐私", "Privacy"],
  infringement: ["侵权", "Infringement"],
  broken: ["无法使用", "Broken"],
  other: ["其他", "Other"],
};

export function Reports() {
  const t = useText(), [state, setState] = useState("OPEN");
  return (
    <>
      <div className={row} role="group" aria-label={t("举报状态", "Report state")}>
        {[["OPEN", t("待处理", "Open")], ["RESOLVED", t("已处理", "Resolved")]].map(([key, label]) => (
          <Button key={key} size="sm" variant={state === key ? "secondary" : "ghost"} aria-pressed={state === key} onClick={() => setState(key)}>{stateIcon(key === "OPEN" ? "open" : "done")}{label}</Button>
        ))}
      </div>
      <ReportList key={state} state={state} />
    </>
  );
}

function ReportList({ state }: { state: string }) {
  const action = useAction();
  const { query, pager } = usePages<{ reports?: Report[] }>("console/app/reports?state=REPORT_STATE_" + state);
  const items = query.data?.reports ?? [];
  return (
    <>
      {action.feedback}
      <State query={query} empty={!items.length} />
      {items.map((r) => <Reported key={r.id} item={r} action={action} />)}
      {pager}
    </>
  );
}

function Reported({ item: r, action }: { item: Report; action: Action }) {
  const t = useText(), api = useAPI(), [note, setNote] = useState("");
  const reason = Object.hasOwn(reasons, r.reason) ? t(...reasons[r.reason]) : r.reason;
  return (
    <section className={panel}>
      <div className={row}>
        <h2 className="text-base font-semibold"><Name>{r.pluginName || r.pluginId}</Name></h2>
        <Badge variant="outline">{reason}</Badge>
        <span className={muted + " ml-auto"}>{date(r.createTime)}</span>
      </div>
      <p className={muted}>{r.pluginId} · {t("举报人", "Reported by")} {r.userId}</p>
      {r.note && <Written text={r.note} label={t("举报说明", "What was reported")} />}
      {r.state === "REPORT_STATE_OPEN" ? (
        <form className={row} onSubmit={(e) => {
          e.preventDefault();
          void action.run(() => api.request("console/app/reports/" + segment(r.id) + ":resolve", "POST", { note: note.trim() }), t("已处理", "Resolved"));
        }}>
          <Input className="min-w-40 flex-1" value={note} onChange={(e) => setNote(e.target.value)} aria-label={t("处理说明", "Resolution note")} placeholder={t("处理说明", "Resolution note")} />
          <Button size="sm" type="submit" disabled={action.busy || !note.trim()}>{t("标记为已处理", "Resolve")}</Button>
        </form>
      ) : (
        <p>{t("处理人", "Resolved by")} {r.resolvedBy} · {date(r.resolveTime ?? "")} · <Name>{r.resolveNote}</Name></p>
      )}
    </section>
  );
}

export function Settings() {
  const query = useRead<MarketSettings>("console/app/market"), action = useAction();
  return (
    <>
      <State query={query} />
      {/* Saving replaces all of them, so what someone else changed meanwhile
          starts the form over. Berth refuses what an older one would undo. */}
      {query.data && <SettingsForm key={JSON.stringify(query.data)} saved={query.data} action={action} />}
      {action.feedback}
    </>
  );
}

const mebi = 1024 ** 2;

function SettingsForm({ saved, action }: { saved: MarketSettings; action: Action }) {
  const t = useText(), api = useAPI(), [open, setOpen] = useState(saved.submissionsOpen);
  return (
    <form className={panel} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const number = (name: string) => Number(data.get(name));
      const settings: MarketSettings = {
        submissionsOpen: open,
        maxPackageBytes: Math.round(number("size") * mebi),
        maxPluginsPerPublisher: number("plugins"),
        maxPendingPerPublisher: number("pending"),
        reservedWords: entries(String(data.get("words"))),
        scriptModules: entries(String(data.get("modules"))),
        revision: saved.revision,
      };
      void action.run(async () => {
        try {
          await api.request("console/app/market", "PUT", settings);
        } catch (error) {
          if (!(error instanceof BerthError) || error.status !== 409) throw error;
          throw new Error(t("未保存：其他人刚改过设置。上面已是最新的设置，请重新修改。", "Not saved: someone else has just changed the settings. They are shown above as they are now. Make your change again."));
        }
      });
    }}>
      <label className={row}>
        <Checkbox checked={open} onCheckedChange={setOpen} />
        {t("接受用户投稿", "Take submissions from users")}
      </label>
      <p className={muted}>{t("关闭后，用户不能提交新插件和新版本。已上架的插件不受影响。", "While off, users cannot submit plugins or versions. What is listed stays.")}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {([
          ["size", t("单个插件的大小上限（MiB）", "Largest package (MiB)"), saved.maxPackageBytes / mebi, 4],
          ["plugins", t("每个提供方的插件数", "Plugins per publisher"), saved.maxPluginsPerPublisher, 20],
          ["pending", t("每个提供方的待审核数", "Pending versions per publisher"), saved.maxPendingPerPublisher, 5],
        ] as const).map(([name, label, value, usual]) => (
          <label key={name}>
            {label}
            <Input className="mt-2" name={name} type="number" min={0} max={name === "size" ? 4 : undefined} step={name === "size" ? "any" : 1} defaultValue={value || ""}
              placeholder={t(`留空为默认值 ${usual}`, `Blank for the default, ${usual}`)} />
          </label>
        ))}
      </div>
      <label>
        {t("保留词", "Reserved words")} <span className={muted}>{t("每行一个。社区提供方和插件的名称不能包含它们。", "One per line. Names of community publishers and plugins cannot contain them.")}</span>
        <Textarea className="mt-2" name="words" defaultValue={saved.reservedWords?.join("\n")} />
      </label>
      <label>
        {t("脚本可用的 Python 模块", "Python modules for scripts")} <span className={muted}>{t("每行一个，填写应用的沙箱在标准库之外提供的顶层模块。", "One per line: the top-level modules that the app's sandbox has beyond the standard library.")}</span>
        <Textarea className="mt-2 font-mono" name="modules" defaultValue={saved.scriptModules?.join("\n")} />
      </label>
      <Button type="submit" className="justify-self-start" disabled={action.busy}>{t("保存设置", "Save settings")}</Button>
    </form>
  );
}

const findings: Record<string, readonly [string, string]> = {
  no_skill_md: ["缺少 SKILL.md", "No SKILL.md"],
  front_matter: ["SKILL.md 的头部信息有误", "Front matter of SKILL.md"],
  too_large: ["超出大小上限", "Too large"],
  too_many_files: ["文件太多", "Too many files"],
  path: ["路径不符合要求", "Path not allowed"],
  file_type: ["文件类型不符合要求", "File type not allowed"],
  hidden_text: ["含不可见字符", "Characters that do not show"],
  secret: ["含密钥", "A key or secret"],
  module: ["沙箱没有此模块", "Module not in the sandbox"],
  macro: ["Office 文件含宏", "Office file with macros"],
  scripts_need_verified: ["提供方须先认证才能提交脚本", "Scripts need a verified publisher"],
  name_reserved: ["名称被保留或已占用", "Name reserved or taken"],
};

// What Berth unpacks at most, and the icon's limit.
const packageMiB = 4, iconKiB = 64;

export function Official() {
  const t = useText(), api = useAPI(), host = useHost()!, { busy, run, feedback } = useAction();
  const [found, setFound] = useState<Finding[]>([]), [stored, setStored] = useState<Version>();
  return (
    <>
      <form className={panel} onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget, data = new FormData(form);
        setFound([]);
        setStored(undefined);
        void run(async () => {
          const archive = data.get("archive") as File, image = data.get("icon") as File;
          if (archive.size > packageMiB * mebi) throw new Error(t(`压缩包过大，请选择不超过 ${packageMiB} MiB 的文件。`, `Package too large. Choose a file up to ${packageMiB} MiB.`));
          if (image.size > iconKiB * 1024) throw new Error(t(`图标过大，请选择不超过 ${iconKiB} KiB 的图片。`, `Icon too large. Choose an image up to ${iconKiB} KiB.`));
          const icon = image.size ? await dataURL(image) : "";
          if (icon && !picture(icon)) throw new Error(t("图标须为 PNG 或 WebP 图片。", "The icon must be a PNG or WebP image."));
          const text = (name: string) => String(data.get(name)).trim();
          const answer = await api.request<{ version?: Version | null; findings?: Finding[] }>("console/app/official", "POST", {
            pluginId: text("pluginId"), name: text("name"), summary: text("summary"), version: text("version"), releaseNote: text("releaseNote"),
            publisherName: text("publisherName"), icon, archive: (await dataURL(archive)).split(",")[1],
          });
          if (!answer.version) {
            setFound(answer.findings ?? []);
            return t("未提交，请先解决下列问题", "Not submitted. Solve what is listed below first");
          }
          setStored(answer.version);
          form.reset();
        }, t("已提交审核", "Submitted for review"));
      }}>
        <p className={muted}>{t("以应用官方的名义发布。与其他投稿一样，需在投稿审核中批准后才会上架。", "Publishes in the name of the app itself. Like any submission, it is listed once it is approved under Submissions.")}</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label>
            {t("插件标识", "Plugin ID")}
            <Input className="mt-2" name="pluginId" required defaultValue="o-" pattern="o-[a-z0-9\-]{1,30}" title={t("o- 之后 1 到 30 个小写字母、数字或连字符", "o- and then 1 to 30 lowercase letters, digits and hyphens")} />
          </label>
          <label>{t("版本", "Version")}<Input className="mt-2" name="version" required placeholder="1.0.0" /></label>
          <label>{t("名称", "Name")}<Input className="mt-2" name="name" required /></label>
          <label>{t("官方提供方名称", "Official publisher's name")}<Input className="mt-2" name="publisherName" minLength={2} maxLength={40} placeholder={t("首次发布时填写，之后忽略", "For the first one, ignored afterwards")} /></label>
        </div>
        <label>{t("简介", "Summary")}<Input className="mt-2" name="summary" required /></label>
        <label>{t("更新说明", "Release note")}<Textarea className="mt-2" name="releaseNote" /></label>
        <div className="grid gap-3 md:grid-cols-2">
          <label>
            {t("压缩包", "Package")} <span className={muted}>.zip / .tgz · {t(`最大 ${packageMiB} MiB`, `Up to ${packageMiB} MiB`)}</span>
            <Input className="mt-2" name="archive" type="file" accept=".zip,.tgz" required />
          </label>
          <label>
            {t("图标", "Icon")} <span className={muted}>PNG / WebP · {t(`最大 ${iconKiB} KiB`, `Up to ${iconKiB} KiB`)}</span>
            <Input className="mt-2" name="icon" type="file" accept="image/png,image/webp" />
          </label>
        </div>
        <Button type="submit" className="justify-self-start" disabled={busy}>{t("提交审核", "Submit for review")}</Button>
        {feedback}
      </form>
      {found.length > 0 && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{t(`发现 ${found.length} 个问题`, found.length === 1 ? "1 problem found" : `${found.length} problems found`)}</AlertTitle>
          <AlertDescription>
            <ul className="grid gap-1">
              {found.map((f, i) => (
                <li key={i}><strong>{Object.hasOwn(findings, f.code) ? t(...findings[f.code]) : f.code}</strong>{f.path && <> · <Name>{f.path}</Name></>}{f.detail && <> · <Name>{f.detail}</Name></>}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {stored && (
        <Button className="justify-self-start" variant="outline" onClick={() => host.history.push(submissionAddress(host.base, stored.pluginId, stored.version))}>{t("去审核", "Review it")} {stored.pluginId} {stored.version}</Button>
      )}
    </>
  );
}
