type AppAccounts = { appId: string; poolId: string };

// Ward expects a member app ID when an operator selects an existing pool.
export function accountSource(apps: AppAccounts[], pool: string): string | undefined {
  return pool ? apps.find((app) => app.poolId === pool)?.appId : "";
}

// Choose which pools to offer by their visible members, but show every known
// member of each pool so the operator can see who else shares the accounts.
export function accountGroups<T extends AppAccounts>(apps: T[], visibleApps?: AppAccounts[]) {
  const visible = visibleApps && new Set(visibleApps.map((app) => app.poolId));
  const pools = new Map<string, T[]>();
  for (const app of apps) {
    if (!app.poolId) continue;
    const members = pools.get(app.poolId);
    if (members) members.push(app);
    else pools.set(app.poolId, [app]);
  }
  return Array.from(pools, ([value, members]) => ({ value, members, visible: !visible || visible.has(value) }));
}
