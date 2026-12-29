// Parley exposes the configured alias, never the RTC management address. Keep
// the UI defensive so an older or misconfigured response cannot render a URL.
export function safeRtcAlias(value: unknown): string | undefined {
  return typeof value === "string" && /^[a-z][a-z0-9_-]{0,62}$/.test(value) ? value : undefined;
}
