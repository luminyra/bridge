// endAfter is when a term of some days from now ends, as ward takes it, or
// undefined for a term that does not end by itself.
export function endAfter(term: string, now = Date.now()): string | undefined {
  const days = Number(term);
  return days > 0 ? new Date(now + days * 86_400_000).toISOString() : undefined;
}
