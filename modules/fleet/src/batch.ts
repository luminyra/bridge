// A cancellation stops dispatch, but cannot undo requests already sent to Fleet.
export async function runBatch<T>(items: T[], signal: AbortSignal, run: (item: T) => Promise<unknown>, report: (item: T, error?: string) => void) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(items.length, 4) }, async () => {
    while (!signal.aborted && next < items.length) {
      const item = items[next++]!;
      let error: string | undefined;
      try {
        await run(item);
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
      report(item, error);
    }
  }));
}
