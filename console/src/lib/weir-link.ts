export type WeirLink = { id: string; name: string; disabled?: boolean; ward_issuer?: string; ward_app_id?: string };
type Page = { apps: WeirLink[]; next?: string };

// Older servers ignore the Ward filter. Check both fields on every returned
// page before concluding that the target has no link.
export async function findWeirLink(issuer: string, app: string, read: (query: Record<string, string>) => Promise<Page>) {
  const cursors = new Set<string>();
  const normalize = (s: string | undefined) => s?.replace(/[/]+$/, "");
  let linked: WeirLink | null = null;
  let after = "";
  do {
    if (cursors.has(after)) throw new Error("Repeated Weir application cursor");
    cursors.add(after);
    const page = await read(after ? { after, limit: "200" } : { ward_issuer: issuer, ward_app_id: app });
    if (!Array.isArray(page.apps)) throw new Error("Invalid Weir application list");
    for (const row of page.apps) {
      if (row.ward_app_id !== app || normalize(row.ward_issuer) !== normalize(issuer)) continue;
      if (linked && linked.id !== row.id) throw new Error("Ambiguous Weir application link");
      linked = row;
    }
    after = page.next ?? "";
  } while (after);
  return linked;
}

// A personal key from an admin account needs its own admin grant as well.
export function isWeirAdmin(who: { member?: { role?: string }; key?: { admin?: boolean } | null } | null | undefined) {
  return who?.member?.role === "admin" && (!who.key || who.key.admin === true);
}
