// refusalOf is which of coffer's common refusals its words, which are in
// English, stand for, and the value that they quote. The console says these in
// its own language.
const known = [
  ["nameTaken", /^a credential with this name exists$/],
  ["subject", /^subject: must be an active machine/],
  ["unknownValue", /^constraints: \S+ "(.*)" was not found with this credential/],
] as const;

export type Refusal = (typeof known)[number][0];

export function refusalOf(detail: string): { key: Refusal; value: string } | undefined {
  for (const [key, words] of known) {
    const found = words.exec(detail);
    if (found) return { key, value: found[1] ?? "" };
  }
}
