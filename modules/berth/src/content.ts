import { hiddenIn, turns } from "@luminyra/console/lib/marks";
import { diffLines, type Diff } from "../../mast/src/lib/diff.ts";
import type { AppSubmission, ContentFile, SubmissionFile } from "./api.ts";

// What an admin is shown of a submitted content plugin, worked out from its
// files. Nothing here trusts what the submitter wrote.

export type Change = "changed" | "added" | "removed" | "same";
export type FileChange = { path: string; change: Change; now?: ContentFile; before?: ContentFile };

export const isScript = (path: string) => path.startsWith("scripts/");

// Instructions and scripts do the most, so they come first of their kind.
const weight = (path: string) => (path === "SKILL.md" ? 0 : isScript(path) ? 1 : 2);

// fileChanges lists the files of a version and those that the one before had,
// what differs first. Without a version before, every file is added.
export function fileChanges(now: ContentFile[] = [], before: ContentFile[] = []): FileChange[] {
  const old = new Map(before.map((f) => [f.path, f]));
  const paths = new Set(now.map((f) => f.path));
  return [
    ...now.map((f): FileChange => {
      const was = old.get(f.path);
      return { path: f.path, now: f, before: was, change: !was ? "added" : was.sha256 === f.sha256 ? "same" : "changed" };
    }),
    ...before.filter((f) => !paths.has(f.path)).map((f): FileChange => ({ path: f.path, before: f, change: "removed" })),
  ].sort((a, b) => Number(a.change === "same") - Number(b.change === "same") || weight(a.path) - weight(b.path) || (a.path < b.path ? -1 : 1));
}

// A file is either text or, in base64, something else.
export type Content = { text: string; data: string; hidden: number; turns: boolean };
export type Contents = { now: Map<string, Content>; before: Map<string, Content> };

// readContents reads every file of a version, and of the one before what
// differs, a few at a time. It fails when one cannot be read: nobody should
// approve what they were not shown.
export async function readContents({ version, previous }: AppSubmission, read: (version: string, path: string) => Promise<SubmissionFile>): Promise<Contents> {
  const out: Contents = { now: new Map(), before: new Map() };
  const queue = fileChanges(version.files, previous?.files).flatMap((f) => [
    ...(f.now ? [{ into: out.now, version: version.version, path: f.path }] : []),
    ...(previous && f.before && f.change !== "same" ? [{ into: out.before, version: previous.version, path: f.path }] : []),
  ]).values();
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (const { into, version, path } of queue) {
      const { text = "", data = "" } = await read(version, path);
      into.set(path, { text, data, hidden: hiddenIn(text), turns: turns(text) });
    }
  }));
  return out;
}

// hosts are the web servers that texts name, such as where a script or an
// instruction would send something.
export function hosts(texts: Iterable<string>): string[] {
  const found = new Set<string>();
  for (const text of texts) for (const [, host] of text.matchAll(/\bhttps?:\/\/([^\s/?#\\"'`<>()[\]{}|,;，。；、）】》」]+)/gi)) found.add(host.toLowerCase());
  return [...found].sort();
}

const context = 3;
// The comparison has a cell for each pair of lines.
const maxCells = 16_000_000;

// compare finds the lines that differ between two texts. What is the same at
// both ends is left out first, so that a small change in a long file is cheap.
// It has no answer when what remains is too much to compare.
export function compare(from: string, to: string): Diff | undefined {
  const a = from.split("\n"), b = to.split("\n");
  const shorter = Math.min(a.length, b.length);
  let start = 0, end = 0;
  while (start < shorter && a[start] === b[start]) start++;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  start = Math.max(0, start - context);
  end = Math.max(0, end - context);
  const left = a.slice(start, a.length - end), right = b.slice(start, b.length - end);
  if (left.length * right.length > maxCells) return undefined;
  const diff = diffLines(left.join("\n"), right.join("\n"), context);
  for (const line of diff.hunks.flatMap((h) => h.lines)) {
    if (line.old) line.old += start;
    if (line.new) line.new += start;
  }
  return diff;
}

// beginning is at most so much of a text, cut where a line ends if it can be
// and never within a character.
export function beginning(text: string, most: number): string {
  if (text.length <= most) return text;
  const line = text.lastIndexOf("\n", most - 1);
  if (line > most / 2) return text.slice(0, line);
  const last = text.charCodeAt(most - 1);
  return text.slice(0, last >= 0xd800 && last < 0xdc00 ? most - 1 : most);
}

// picture is the icon of a submission when it is an image in itself, never an
// address that the admin's browser would call.
export function picture(icon?: string) {
  return icon && /^data:image\/(?:png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(icon) ? icon : undefined;
}

// entries are the lines of a field that lists one thing per line.
export function entries(text: string): string[] {
  return [...new Set(text.split("\n").map((line) => line.trim()).filter(Boolean))];
}

export function fileSize(bytes: number) {
  return bytes < 1024 ? bytes + " B" : bytes < 1024 ** 2 ? (bytes / 1024).toFixed(1) + " KiB" : (bytes / 1024 ** 2).toFixed(1) + " MiB";
}
