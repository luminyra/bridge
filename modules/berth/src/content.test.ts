import assert from "node:assert/strict";
import test from "node:test";
import type { AppSubmission, ContentFile } from "./api.ts";
import { beginning, compare, entries, fileChanges, hosts, picture, readContents } from "./content.ts";

const file = (path: string, sha256 = path): ContentFile => ({ path, size: 1, sha256 });

test("files that differ come first, instructions and scripts ahead of the rest", () => {
  const now = [file("SKILL.md", "new"), file("assets/a.png"), file("references/a.md", "new"), file("scripts/run.py")];
  const before = [file("SKILL.md"), file("assets/a.png"), file("references/a.md"), file("references/gone.md")];
  assert.deepEqual(fileChanges(now, before).map((f) => [f.path, f.change]), [
    ["SKILL.md", "changed"], ["scripts/run.py", "added"], ["references/a.md", "changed"], ["references/gone.md", "removed"], ["assets/a.png", "same"],
  ]);
  assert.ok(fileChanges(now).every((f) => f.change === "added"));
});

test("every file is read, and of the version before only what differs", async () => {
  const item = {
    plugin: { id: "p" },
    version: { version: "2.0.0", files: [file("SKILL.md", "new"), file("same.md"), file("assets/a.png")] },
    previous: { version: "1.0.0", files: [file("SKILL.md"), file("same.md"), file("gone.md")] },
  } as unknown as AppSubmission;
  const asked: string[] = [];
  const contents = await readContents(item, async (version, path) => {
    asked.push(version + " " + path);
    return path.endsWith(".png") ? { path, data: "AAAA" } : { path, text: version === "2.0.0" ? "a\u200bb" : "ab" };
  });
  assert.deepEqual(asked.sort(), ["1.0.0 SKILL.md", "1.0.0 gone.md", "2.0.0 SKILL.md", "2.0.0 assets/a.png", "2.0.0 same.md"]);
  assert.equal(contents.now.get("SKILL.md")!.hidden, 1);
  assert.equal(contents.before.get("SKILL.md")!.hidden, 0);
  assert.equal(contents.now.get("assets/a.png")!.data, "AAAA");
  await assert.rejects(readContents(item, async (_, path) => {
    if (path === "same.md") throw new Error("unread");
    return { path, text: "" };
  }), /unread/);
});

test("a change in a long text keeps the numbers of its lines", () => {
  const lines = Array.from({ length: 50_000 }, (_, i) => "line " + (i + 1));
  const changed = lines.with(29_999, "other");
  const diff = compare(lines.join("\n") + "\n", changed.join("\n") + "\n")!;
  assert.deepEqual([diff.added, diff.removed, diff.hunks.length], [1, 1, 1]);
  assert.deepEqual(diff.hunks[0].lines.map((l) => [l.kind, l.old, l.new]), [
    ["same", 29_997, 29_997], ["same", 29_998, 29_998], ["same", 29_999, 29_999],
    ["del", 30_000, undefined], ["add", undefined, 30_000],
    ["same", 30_001, 30_001], ["same", 30_002, 30_002], ["same", 30_003, 30_003],
  ]);
  assert.deepEqual(compare("", "a\nb\n")!.hunks[0].lines.map((l) => [l.kind, l.new, l.text]), [["add", 1, "a"], ["add", 2, "b"]]);
  assert.deepEqual(compare("a\n", "a")!.hunks, []);
  assert.equal(compare(lines.join("\n"), lines.map((l) => "new " + l).join("\n")), undefined);
});

test("a text is cut between lines, and never within a character", () => {
  assert.equal(beginning("short", 10), "short");
  assert.equal(beginning("aaaaaa\nbbbb", 9), "aaaaaa");
  assert.equal(beginning("abc😀def", 4), "abc");
  assert.equal(beginning("abc😀def", 5), "abc😀");
});

test("only an embedded PNG or WebP image is drawn as an icon", () => {
  assert.equal(picture("data:image/png;base64,iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");
  for (const icon of [undefined, "", "https://track.example/x.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,AAAA", 'data:image/png;base64,AA" onerror="x', "data:image/png;base64,iVBO\nRw0KGgo="]) assert.equal(picture(icon), undefined);
});

test("web addresses are found once each, whatever follows them", () => {
  assert.deepEqual(hosts(["See https://B.example/x，or (http://a.example:8080).", "https://b.example，再看 https://c.example。", "no address"]), ["a.example:8080", "b.example", "c.example"]);
});

test("lines of a field become entries without blanks or repeats", () => {
  assert.deepEqual(entries(" 官方 \n\nopenpyxl\r\n官方\n"), ["官方", "openpyxl"]);
});
