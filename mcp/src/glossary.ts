import consoleEn from "../../console/src/locales/en.json" with { type: "json" };
import consoleZh from "../../console/src/locales/zh.json" with { type: "json" };
import bellEn from "../../modules/bell/src/locales/en.json" with { type: "json" };
import bellZh from "../../modules/bell/src/locales/zh.json" with { type: "json" };
import cofferEn from "../../modules/coffer/src/locales/en.json" with { type: "json" };
import cofferZh from "../../modules/coffer/src/locales/zh.json" with { type: "json" };
import crateEn from "../../modules/crate/src/locales/en.json" with { type: "json" };
import crateZh from "../../modules/crate/src/locales/zh.json" with { type: "json" };
import larkEn from "../../modules/lark/src/locales/en.json" with { type: "json" };
import larkZh from "../../modules/lark/src/locales/zh.json" with { type: "json" };
import mastEn from "../../modules/mast/src/locales/en.json" with { type: "json" };
import mastZh from "../../modules/mast/src/locales/zh.json" with { type: "json" };
import murmurEn from "../../modules/murmur/src/locales/en.json" with { type: "json" };
import murmurZh from "../../modules/murmur/src/locales/zh.json" with { type: "json" };
import quayEn from "../../modules/quay/src/locales/en.json" with { type: "json" };
import quayZh from "../../modules/quay/src/locales/zh.json" with { type: "json" };
import tillEn from "../../modules/till/src/locales/en.json" with { type: "json" };
import tillZh from "../../modules/till/src/locales/zh.json" with { type: "json" };
import wardEn from "../../modules/ward/src/locales/en.json" with { type: "json" };
import wardZh from "../../modules/ward/src/locales/zh.json" with { type: "json" };
import weirEn from "../../modules/weir/src/locales/en.json" with { type: "json" };
import weirZh from "../../modules/weir/src/locales/zh.json" with { type: "json" };
import deckEn from "../../src/locales/en.json" with { type: "json" };
import deckZh from "../../src/locales/zh.json" with { type: "json" };
import { type Name, names } from "../../src/places.ts";

// The services describe their operations in English. Deck's pages name the
// same things in both languages, so its catalogs translate a Chinese query,
// each service's in its own words: 冻结 is one thing in ward and another in
// till. fleet, berth, beacon and the rest have theirs in Deck's own catalog.
export const catalogs: Partial<Record<Name, [en: object, zh: object]>> = {
  bell: [bellEn, bellZh],
  coffer: [cofferEn, cofferZh],
  crate: [crateEn, crateZh],
  lark: [larkEn, larkZh],
  mast: [mastEn, mastZh],
  murmur: [murmurEn, murmurZh],
  quay: [quayEn, quayZh],
  till: [tillEn, tillZh],
  ward: [wardEn, wardZh],
  weir: [weirEn, weirZh],
};

// What a page need not say, or says in other words than an operation's name.
const verbs: [zh: string, en: string][] = [
  ...["查询", "查看", "查找", "搜索", "列出", "获取", "读取", "有哪些"].map((zh): [string, string] => [zh, "list"]),
  ...["创建", "新建", "新增", "添加"].map((zh): [string, string] => [zh, "create"]),
  ...["删除", "移除", "清除"].map((zh): [string, string] => [zh, "delete"]),
  ...["修改", "更新", "编辑", "更改", "设置"].map((zh): [string, string] => [zh, "update"]),
  ...["吊销", "撤销", "作废"].map((zh): [string, string] => [zh, "revoke"]),
  ...["封禁", "停用", "禁用", "冻结", "暂停", "封号"].map((zh): [string, string] => [zh, "disable"]),
  ...["启用", "恢复", "解封", "解冻"].map((zh): [string, string] => [zh, "enable"]),
  ...["批准", "审批", "通过"].map((zh): [string, string] => [zh, "approve"]),
  ...["拒绝", "驳回"].map((zh): [string, string] => [zh, "reject"]),
  ["取消", "cancel"], ["退款", "refund"], ["退订", "cancel subscription"], ["发布", "publish"], ["回滚", "rollback"],
  ["踢下线", "kick"], ["断开", "kick"], ["重试", "retry"], ["发送", "send"], ["轮换", "rotate"], ["导出", "export"],
  ["用户", "user"], ["账号", "user"], ["密钥", "key"], ["角色", "role"], ["会话", "session"], ["审计", "audit"],
  ["记录", "log"], ["日志", "log"], ["历史", "history"], ["统计", "stats"], ["概览", "overview"], ["权限", "permission"],
];

// Glossary has the English of Chinese terms, each way to say it on its own.
export type Glossary = ReadonlyMap<string, ReadonlySet<string>>;

function collect(into: Map<string, Set<string>>, en: unknown, zh: unknown) {
  if (typeof zh === "string" && typeof en === "string") {
    // Labels, not sentences or templates.
    if (/^\p{Script=Han}{2,8}$/u.test(zh) && /^[A-Za-z][A-Za-z '&/-]*$/.test(en) && en.split(" ").length <= 4) {
      if (!into.has(zh)) into.set(zh, new Set());
      into.get(zh)!.add(en.toLowerCase());
    }
  } else if (zh && en && typeof zh === "object" && typeof en === "object") {
    for (const [key, value] of Object.entries(zh)) collect(into, (en as Record<string, unknown>)[key], value);
  }
}

const common: [en: object, zh: object][] = [[consoleEn, consoleZh], [deckEn, deckZh]];

export const glossaries = Object.fromEntries(names.map((name) => {
  const terms = new Map<string, Set<string>>();
  for (const [zh, en] of verbs) terms.set(zh, new Set([en]));
  for (const [en, zh] of [...common, ...(catalogs[name] ? [catalogs[name]] : [])]) collect(terms, en, zh);
  return [name, terms];
})) as unknown as Record<Name, Glossary>;
