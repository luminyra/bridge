import { serviceKeywords } from "../../src/lib/navigation.ts";
import { type Name, names } from "../../src/places.ts";
import type { Operation } from "./catalog.ts";
import { glossaries } from "./glossary.ts";

const ignored = new Set("a all an and are as at be by can do for from how i in is it its me my of on or our please show tell that the their them this to us want was we what which who with you your".split(" "));

// Words that operators and operations use for the same thing.
const alike = [
  ["list", "get", "read", "find", "search", "view", "lookup"],
  ["create", "add", "new", "register", "issue"],
  ["delete", "remove", "erase", "purge"],
  ["update", "edit", "change", "modify", "set", "save", "configure", "put", "patch"],
  ["disable", "suspend", "ban", "block", "freeze", "pause", "stop", "deactivate"],
  ["enable", "restore", "unban", "unblock", "unsuspend", "resume", "activate"],
  ["approve", "decide", "review", "accept"],
  ["reject", "deny", "decline", "decide"],
  ["revoke", "invalidate", "delete", "end"],
  ["cancel", "stop", "end"],
  ["kick", "disconnect"],
  ["user", "account", "member", "person", "people"],
  ["app", "application"],
  ["log", "record", "event", "history"],
  ["stat", "metric", "usage"],
].map((words) => new Set(words));

// wordsOf splits names and text into words, without their plural.
function wordsOf(text: string): string[] {
  return (text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((word) => !ignored.has(word))
    .map((word) => word.length > 3 ? word.replace(/ies$/, "y").replace(/(ss|us|is)$|s$/, "$1") : word);
}

// The words of an operation, each with how much it says about it.
interface Entry {
  operation: Operation;
  words: Map<string, number>;
}

function entryOf(operation: Operation): Entry {
  const { service, tool } = operation;
  const words = new Map<string, number>();
  const add = (text: string, weight: number) => {
    for (const word of wordsOf(text)) words.set(word, Math.max(words.get(word) ?? 0, weight));
  };
  add(tool.name, 5);
  add(tool.title ?? tool.annotations?.title ?? "", 4);
  add(tool.description ?? "", 1.5);
  add(Object.keys(tool.inputSchema.properties ?? {}).join(" "), 1);
  for (const word of serviceKeywords(service)) add(word, 2);
  return { operation, words };
}

// A term of a query is met by any of the ways to say it, and one of several
// words by as many of them as an operation has.
type Term = string[][];

function termsOf(query: string, service: Name): Term[] {
  const terms: Term[] = wordsOf(query).map((word) => [[word]]);
  const glossary = glossaries[service];
  const own = serviceKeywords(service, true);
  for (const [run] of query.matchAll(/\p{Script=Han}+/gu)) {
    for (let at = 0; at < run.length;) {
      let length = Math.min(8, run.length - at);
      let term: Term | undefined;
      for (; length > 1 && !term; length--) {
        const word = run.slice(at, at + length);
        const ways = [...glossary.get(word) ?? []].map(wordsOf).filter((words) => words.length);
        // What the service itself is called or about is as good as its code.
        if (own.some((text) => text.includes(word))) ways.push([service]);
        if (ways.length) {
          term = ways;
          break;
        }
      }
      if (term) terms.push(term);
      at += term ? length : 1;
    }
  }
  return terms;
}

// search ranks the operations by how well they fit the query, in English,
// Chinese or both. Without one it returns all of them by name.
export function search(operations: Operation[], query: string): Operation[] {
  const wanted = query.trim().toLowerCase();
  const byName = [...operations].sort((a, b) => a.name.localeCompare(b.name));
  if (!wanted) return byName;
  const entries = byName.map(entryOf);
  const known = new Map<string, number>();
  for (const { words } of entries) for (const word of words.keys()) known.set(word, (known.get(word) ?? 0) + 1);
  const rarity = (word: string) => Math.log(1 + entries.length / (known.get(word) ?? entries.length));

  // How well one word is met: itself best, then what begins with it, as pay
  // does payment, then another word for the same.
  const fit = (word: string, words: Map<string, number>) => {
    let best = (words.get(word) ?? 0) * rarity(word);
    for (const [other, weight] of words) {
      if (word.length > 2 && other !== word && (other.startsWith(word) || (other.length > 3 && word.startsWith(other)))) best = Math.max(best, 0.7 * weight * rarity(other));
    }
    for (const group of alike) {
      if (group.has(word)) for (const other of group) best = Math.max(best, 0.6 * (words.get(other) ?? 0) * rarity(other));
    }
    return best;
  };

  const terms = Object.fromEntries(names.map((name) => [name, [] as Term[]])) as Record<Name, Term[]>;
  for (const name of new Set(operations.map(({ service }) => service))) terms[name] = termsOf(query, name);
  const most = Math.max(...Object.values(terms).map((list) => list.length));
  return entries.flatMap(({ operation, words }) => {
    if (operation.name === wanted || operation.tool.name === wanted) return [{ operation, score: Infinity }];
    let met = 0;
    let sum = 0;
    for (const term of terms[operation.service]) {
      const score = Math.max(...term.map((way) => way.reduce((total, word) => total + fit(word, words), 0) / way.length));
      if (score > 0) met++;
      sum += score;
    }
    return met ? [{ operation, score: sum * met / most }] : [];
  }).sort((a, b) => b.score - a.score).map(({ operation }) => operation);
}

// serviceNamed returns the service by its code, or by a name or an alias of
// either language, as in Deck's own search.
export function serviceNamed(text: string): Name | undefined {
  const wanted = text.trim().toLowerCase();
  return names.find((name) => name === wanted) ?? names.find((name) => aliasesOf(name).some((word) => word.toLowerCase() === wanted));
}

// The group of a service, the last two keywords, names several.
function aliasesOf(name: Name) {
  return serviceKeywords(name).slice(0, -2);
}
