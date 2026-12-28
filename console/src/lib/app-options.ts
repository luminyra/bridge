export type AppOption = { appId: string; name: string; iconUrl?: string };

export function serviceAppOptions(ids: readonly string[], directory: readonly AppOption[] = []): AppOption[] {
  const profiles = new Map(directory.map(app => [app.appId, app]));
  return [...new Set(ids)].map(appId => profiles.get(appId) ?? { appId, name: appId });
}

export function findAppOptions(apps: readonly AppOption[], text: string) {
  const q = text.trim().toLowerCase();
  return q ? apps.filter(a => a.name.toLowerCase().includes(q) || a.appId.toLowerCase().includes(q)) : apps;
}
