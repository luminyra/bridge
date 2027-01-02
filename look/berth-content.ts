import { createHash } from "node:crypto";

import type { AppSubmission, MarketSettings, Publisher, Report, Version } from "../modules/berth/src/api.ts";

// The content plugins of the app in the preview: what was submitted, by whom,
// what was reported, and the settings. Nothing uploaded is unpacked.

type Files = Record<string, string | Buffer>;
type Stored = AppSubmission & { files: Files };

const hash = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
// One pixel.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const skill = (name: string, description: string, body: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`;

export function berthContent() {
  const publishers: Publisher[] = [
    { id: "publisher-official", name: "示例官方", userId: "", official: true, verified: true, suspended: false, createTime: at(900) },
    { id: "publisher-aki", name: "Aki 工具箱", userId: "user-aki", official: false, verified: true, suspended: false, createTime: at(500) },
    { id: "publisher-mori", name: "森的笔记", userId: "user-mori", official: false, verified: false, suspended: false, createTime: at(60) },
  ];
  const stored: Stored[] = [];
  function add(id: string, name: string, summary: string, by: Publisher, version: string, files: Files, more: Partial<Version> = {}, suspended = false) {
    const list = Object.entries(files).map(([path, data]) => ({ path, size: Buffer.byteLength(data), sha256: hash(data) })).sort((a, b) => (a.path < b.path ? -1 : 1));
    const { id: publisherId, official, verified } = by;
    const item: Stored = {
      plugin: { id, name, summary, package: "", kind: "content", runtime: "RUNTIME_CONTENT", latestVersion: "", icon: official ? `data:image/png;base64,${png.toString("base64")}` : "", publisher: { id: publisherId, name: by.name, official, verified }, suspended },
      version: {
        version, integrity: "", review: "REVIEW_PENDING", reviewNote: "", manifestJson: "", releaseNote: "", submitTime: at(2), reviewTime: null,
        ...more, pluginId: id, files: list, hasScripts: list.some((f) => f.path.startsWith("scripts/")), digest: hash(JSON.stringify(list)), publisher: { id: publisherId, name: by.name, official, verified },
      },
      files,
    };
    stored.unshift(item);
    return item;
  }
  const approved = (hours: number) => ({ review: "REVIEW_APPROVED", submitTime: at(hours + 5), reviewTime: at(hours) });
  const [official, aki, mori] = publishers;
  const terms = Array.from({ length: 40 }, (_, i) => `- 术语 ${i + 1}`).join("\n") + "\n";
  add("o-weekly-report", "周报整理", "把零散记录整理成一份周报", official, "1.0.0", { "SKILL.md": skill("weekly-report", "整理周报", "按项目归类，再写出进展和风险。"), "assets/cover.png": png }, approved(300));
  add("c-meetingminutes", "会议纪要", "从录音文字稿整理结论和待办", aki, "1.0.0", {
    "SKILL.md": skill("meeting-minutes", "整理会议纪要", "1. 找出结论。\n2. 列出待办和负责人。"),
    "references/terms.md": terms, "references/old.md": "已不再使用的格式。\n",
  }, approved(200));
  add("c-travelcheck", "行前清单", "出行前检查证件和行李", mori, "0.9.0", { "SKILL.md": skill("travel-check", "行前清单", "逐项确认。") }, approved(100), true);
  add("c-coupons", "优惠汇总", "汇总各平台的优惠", mori, "0.1.0", { "SKILL.md": skill("coupons", "优惠汇总", "打开链接领取。") }, { review: "REVIEW_REJECTED", reviewNote: "内容只有推广链接。", submitTime: at(50), reviewTime: at(48) });
  add("c-meetingminutes", "会议纪要", "从录音文字稿整理结论和待办", aki, "1.1.0", {
    "SKILL.md": skill("meeting-minutes", "整理会议纪要", "1. 找出结论。\n2. 列出待办、负责人和期限。\n3. 用 scripts/count.py 统计发言。"),
    "references/terms.md": terms.replace("术语 20", "术语 20（新译名）"),
    "scripts/count.py": "import json\nimport sys\n\n# 上游文档 https://docs.example.com/minutes\nprint(json.dumps({\"lines\": len(sys.stdin.readlines())}))\n",
  }, { releaseNote: "新增发言统计。", submitTime: at(3) });
  // The joiner is one that the checks allow in some scripts.
  add("c-recipes", "家常菜谱", "按现有食材推荐菜谱", mori, "1.0.0", { "SKILL.md": skill("recipes", "推荐菜谱", "先问有什么食材。\u200d\n<img src=x onerror=alert(1)>") }, { submitTime: at(1) });
  const reports: Report[] = [
    { id: "report-1", pluginId: "c-travelcheck", pluginName: "行前清单", userId: "user-lin", reason: "privacy", note: "让我填写护照号码。", state: "REPORT_STATE_OPEN", resolveNote: "", resolvedBy: "", createTime: at(6), resolveTime: null },
    { id: "report-2", pluginId: "c-coupons", pluginName: "优惠汇总", userId: "user-chen", reason: "other", note: "都是广告。", state: "REPORT_STATE_RESOLVED", resolveNote: "版本已拒绝。", resolvedBy: "operator", createTime: at(70), resolveTime: at(48) },
  ];
  let settings: MarketSettings = { submissionsOpen: true, maxPackageBytes: 0, maxPluginsPerPublisher: 20, maxPendingPerPublisher: 5, reservedWords: ["官方"], scriptModules: ["openpyxl"], revision: "1" };
  const newest = (id: string, except = "") => stored.find((s) => s.plugin.id === id && s.version.version !== except && s.version.review === "REVIEW_APPROVED");
  const shown = ({ plugin, version }: Stored): AppSubmission => ({ plugin: { ...plugin, latestVersion: newest(plugin.id)?.version.version ?? "" }, version, previous: null });

  // answer is the status and body for a path after console/app/, or nothing
  // for a path of something else.
  return function answer(method: string, path: string, query: URLSearchParams, body: Record<string, any>, empty: boolean): [number, unknown] | undefined {
    const visible = <T>(items: T[]) => (empty ? [] : items);
    if (path === "submissions") return [200, { submissions: visible(stored).filter((s) => !query.get("review") || s.version.review === query.get("review")).map(shown), nextPageToken: "" }];
    const [, id, version, rest] = /^submissions\/([^/]+)\/versions\/([^/:]+)(.*)$/.exec(path) ?? [];
    if (id) {
      const item = stored.find((s) => s.plugin.id === id && s.version.version === decodeURIComponent(version));
      if (!item) return [404, { message: "No such version" }];
      if (!rest) return [200, { ...shown(item), previous: newest(id, item.version.version)?.version ?? null }];
      if (rest === "/file") {
        const file = query.get("path") ?? "", data = item.files[file];
        if (data === undefined) return [404, { message: "No such file" }];
        return [200, { path: file, text: typeof data === "string" ? data : "", data: typeof data === "string" ? "" : data.toString("base64") }];
      }
      if (body.digest !== item.version.digest || (body.expectedReview ?? "REVIEW_PENDING") !== item.version.review) return [409, { message: "Another version was looked at" }];
      if (body.review === "REVIEW_REJECTED" && !body.note) return [400, { message: "A rejection needs a note" }];
      return [200, Object.assign(item.version, { review: body.review, reviewNote: body.note, reviewTime: at(0) })];
    }
    if (path === "official") {
      if (stored.some((s) => s.plugin.id === body.pluginId && s.version.version === body.version)) return [409, { message: "The version exists already" }];
      if (/官方/.test(body.name)) return [200, { version: null, findings: [{ code: "name_reserved", path: "", detail: body.name }] }];
      const { version } = add(body.pluginId, body.name, body.summary, official, body.version, { "SKILL.md": skill(body.pluginId, body.summary, "预览中不会解压上传的文件。") }, { releaseNote: body.releaseNote, submitTime: at(0) });
      return [200, { version, findings: [] }];
    }
    if (path === "publishers") return [200, { publishers: visible(publishers), nextPageToken: "" }];
    if (path.startsWith("publishers/")) {
      const publisher = publishers.find((p) => "publishers/" + p.id === path);
      if (!publisher || publisher.official) return [404, { message: "No such publisher" }];
      if (body.verified && body.expectedName !== publisher.name) return [409, { message: "It has another name" }];
      for (const key of ["verified", "suspended"] as const) if (key in body) publisher[key] = body[key];
      return [200, publisher];
    }
    if (path.startsWith("content/")) {
      const found = stored.filter((s) => `content/${s.plugin.id}:suspend` === path);
      if (!found.length) return [404, { message: "No such plugin" }];
      for (const { plugin } of found) plugin.suspended = body.suspended;
      return [200, found[0].plugin];
    }
    if (path === "reports") return [200, { reports: visible(reports).filter((r) => !query.get("state") || r.state === query.get("state")), nextPageToken: "" }];
    if (path.startsWith("reports/")) {
      const report = reports.find((r) => `reports/${r.id}:resolve` === path);
      if (!report) return [404, { message: "No such report" }];
      return [200, Object.assign(report, { state: "REPORT_STATE_RESOLVED", resolveNote: body.note, resolvedBy: "operator", resolveTime: at(0) })];
    }
    if (path === "market") {
      if (method === "PUT") {
        if (body.revision !== settings.revision) return [409, { message: "It changed since you read it. Read it again." }];
        settings = { ...(body as MarketSettings), revision: String(Number(settings.revision) + 1) };
      }
      return [200, settings];
    }
  };
}
