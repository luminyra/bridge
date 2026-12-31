// ward answers errors as problem details ({title, status, detail}), in the
// language it is asked in. saidBy is what it says is wrong, or undefined when
// the answer is not ward's: a proxy's page, or none.
export function saidBy(text: string): string | undefined {
  try {
    const v = JSON.parse(text);
    return v?.detail || v?.title || v?.message ? String(v.detail || v.title || v.message) : undefined;
  } catch {
    return undefined;
  }
}

// failureOf is what the console says itself of an answer that is not
// ward's. Status 0 is no answer at all.
export function failureOf(status: number): "network" | "server" | "refused" {
  return status === 0 ? "network" : status >= 500 ? "server" : "refused";
}

// unsure says that a change that failed may have been made all the same: the
// way to ward or ward itself failed, rather than ward refusing it.
export function unsure(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status !== "number" || status < 400 || status >= 500 || status === 408;
}

// toldOnce sends a change whose answer tells a secret this once, and which
// makes another when it is sent again. When what became of it is unknown, the
// error is said, which says what to look at first.
export async function toldOnce<T>(send: Promise<T>, said: string): Promise<T> {
  try {
    return await send;
  } catch (e) {
    throw unsure(e) ? new Error(said, { cause: e }) : e;
  }
}
