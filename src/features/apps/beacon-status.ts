// The operator response is scoped by app_id. Its apps array is the operator's
// accessible subset; absence does not establish that the app is unconfigured.
export async function beaconScope(app: string, read: (query: { app_id: string }) => Promise<unknown>) {
  if (!app) return null;
  let result: unknown;
  try {
    result = await read({ app_id: app });
  } catch (error) {
    if ((error as { status?: number } | null)?.status === 403) return null;
    throw error;
  }
  if (!result || typeof result !== "object" || !("apps" in result) || !Array.isArray(result.apps) || !result.apps.includes(app)) return null;
  if (!("env" in result) || typeof result.env !== "string" || !result.env) return null;
  return { env: result.env };
}
