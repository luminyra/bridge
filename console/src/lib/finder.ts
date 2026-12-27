import type { HostRows } from "./host";

// match ranks a result for what was typed: every word typed must be in
// its title or keywords, a title that starts with the query first, then
// a word that does, then anywhere. cmdk's own match takes letters in
// order with gaps, which finds "openai" for "deep".
export function match(value: string, search: string, keywords?: string[]): number {
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const fields = (keywords ?? []).map((k) => k.toLowerCase());
  const hay = fields.join(" ");
  if (!words.every((w) => hay.includes(w))) return 0;
  const q = words.join(" ");
  const title = fields[0] ?? "";
  // Free-form lookups echo the query. Never treat the echo as an exact
  // business object or page. Prefer the local lookup to a global user search.
  if (value.startsWith("host person ")) return 0.1;
  if (value.startsWith("look up ")) return 0.2;
  if (value.startsWith("host service ") && (title === q || fields.slice(1).includes(q))) return 1;
  if (value.startsWith("host app ") && fields.includes(q)) return 0.99;
  if (title === q) return 0.98;
  if (title.startsWith(q)) return 0.9;
  if (fields.some((f) => f.split(/[\s\-_/.·]+/).some((part) => part.startsWith(words[0])))) return 0.7;
  return 0.4;
}

// cmdk can select the first matching group in DOM order even when another
// group scores higher. Give exact destinations their place in the markup.
export function orderGroups(groups: HostRows[], query: string) {
  const first: HostRows[] = [];
  const rest: HostRows[] = [];
  for (const group of groups) {
    const exact = query && group.rows.some((row) =>
      match("host " + row.value, query, [row.title, ...(row.keywords ?? [])]) >= 0.99);
    (exact ? first : rest).push(group);
  }
  return { first, rest };
}
