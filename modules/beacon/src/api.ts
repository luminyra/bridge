import type { Connection } from "@luminyra/console/embed";
import { mutations } from "@luminyra/console/lib/cache";
import { QueryClient } from "@tanstack/react-query";
import { sdkFetch } from "../../../src/lib/sdk.ts";

export type Operator = { id: string; apps: string[]; destinations: string[]; events: string[]; attribution: "first" | "last"; env: string };
// Rules are what operators change of an app. Until they save some, those of the
// deployment hold.
export type Rules = { destinations: string[]; attribution: "first" | "last"; window_days: number; events: string[]; conversions: string[] };
export type Settings = Rules & { revision: string; saved: boolean; editable: boolean; updated_by?: string; updated_at?: string };
export type SettingsChange = { revision: number; actor: string; changed_at: string; before: Rules; after: Rules };
// UsingCampaign is an active campaign that keeps a destination from being removed.
export type UsingCampaign = { id: string; name: string; destination: string };
export type Scope = { app_id: string; env: string };
// An item of a Beacon that knows no revisions has none.
export type Source = { id: string; name: string; revision?: string };
export type Placement = Source & { channel: string };
export type Status = "active" | "paused" | "revoked";
export type Campaign = Source & { goal: string; destination: string; status: Status; starts_at: string; ends_at: string };
export type Link = Source & { campaign: string; placement: string; status: Status; expires_at: string; shareable: boolean; url: string; code: string };
export type State = { campaigns: Campaign[]; channels: Source[]; placements: Placement[]; links: Link[] };
export type Kind = keyof State;
export type Summary = Record<Kind | "eligible_campaigns", number>;
export type Criteria = Partial<Record<"campaign" | "channel" | "placement" | "q" | "id", string>> & { eligible?: boolean; active?: boolean };
export type Related = Pick<State, "campaigns" | "channels" | "placements">;
export type Page<K extends Kind> = { items: State[K]; next_cursor?: string; active_count?: number; related: Related };
export type Funnel = {
  attribution?: "first" | "last";
  referral?: string;
  campaign?: string;
  channel?: string;
  placement?: string;
  link?: string;
  steps: string[];
  startTime: string;
  endTime: string;
};
export type Report = { steps: { name: string; count: number; unique: number; reached: number }[] };

export type Invitation = {
  id: string; batchId: string; codeHint?: string; inviterId?: string; maxUses: number; usedCount: number; reservedCount: number;
  status: "active" | "exhausted" | "expired" | "revoked"; createdAt: string; expiresAt?: string;
};
export type Redemption = {
  reservationId: string; userId: string; status: "reserved" | "confirmed" | "released" | "expired";
  createdAt: string; expiresAt: string; confirmedAt?: string;
};
export type IssuedBatch = { batchId: string; items: (Invitation & { code: string })[] };
type Records<T> = { items: T[]; nextCursor?: string };

export class Beacon {
  readonly client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000 }, mutations } });
  private readonly connection: Pick<Connection, "server" | "bearer" | "expired">;
  constructor(connection: Pick<Connection, "server" | "bearer" | "expired">) {
    this.connection = connection;
  }
  private async request<T>(path: string, query: Record<string, string>, signal?: AbortSignal, body?: unknown, key?: string): Promise<T> {
    const url = new URL("v1/admin/" + path, this.connection.server);
    url.search = new URLSearchParams(query).toString();
    const response = await sdkFetch(this.connection, url, {
      method: body ? "POST" : "GET",
      headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...(key && { "Idempotency-Key": key }) },
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null),
        error = body?.error;
      throw Object.assign(new Error(typeof error === "string" ? error.slice(0, 300) : "HTTP " + response.status), {
        status: response.status,
        ...(Array.isArray(body?.campaigns) && { campaigns: body.campaigns as UsingCampaign[] }),
      });
    }
    return response.json();
  }
  operator(app: string, signal?: AbortSignal) {
    return this.request<Operator>("operator", app ? { app_id: app } : {}, signal);
  }
  summary(scope: Scope, signal?: AbortSignal) {
    return this.request<Summary>("summary", scope, signal);
  }
  async catalog<K extends Kind>(scope: Scope, kind: K, criteria: Criteria, cursor = "", limit = 20, signal?: AbortSignal): Promise<Page<K>> {
    const params: Record<string, string> = { ...scope, kind, limit: String(limit) };
    for (const [key, value] of Object.entries({ ...criteria, cursor })) if (value) params[key] = String(value);
    const data = await this.request<Page<K>>("catalog", params, signal);
    return {
      ...data,
      items: data.items ?? [],
      related: { campaigns: data.related?.campaigns ?? [], channels: data.related?.channels ?? [], placements: data.related?.placements ?? [] },
    };
  }
  invitations(scope: Scope, batchId: string, cursor: string, signal?: AbortSignal) {
    return this.request<Records<Invitation>>("invitations", { ...scope, limit: "50", ...(batchId && { batchId }), ...(cursor && { cursor }) }, signal);
  }
  redemptions(scope: Scope, id: string, cursor: string, signal?: AbortSignal) {
    return this.request<Records<Redemption>>("invitations/" + encodeURIComponent(id) + "/redemptions", { ...scope, limit: "50", ...(cursor && { cursor }) }, signal);
  }
  // What a request that failed did is not known when its reply was lost, so
  // that a failed change reads the lists again too. With the same key, Beacon
  // takes another try for the same change.
  async issue(scope: Scope, spec: { count: number; maxUses: number; inviterId?: string; expiresAt?: string }, key?: string) {
    try {
      return await this.request<IssuedBatch>("invitations", scope, undefined, spec, key);
    } finally {
      void this.client.invalidateQueries({ queryKey: ["beacon", scope, "invitations"] });
    }
  }
  async revoke(scope: Scope, id: string) {
    await this.request("invitations/" + encodeURIComponent(id) + "/revoke", scope, undefined, {});
    await this.client.invalidateQueries({ queryKey: ["beacon", scope, "invitations"] });
  }
  async exportLinks(scope: Scope, criteria: Criteria, signal: AbortSignal) {
    const links: Link[] = [],
      seen = new Set<string>();
    let cursor = "";
    do {
      if (seen.has(cursor)) throw new Error("Repeated catalog cursor");
      seen.add(cursor);
      const page = await this.catalog(scope, "links", { ...criteria, active: true }, cursor, 100, signal);
      links.push(...page.items);
      cursor = page.next_cursor ?? "";
    } while (cursor);
    return links;
  }
  async save(scope: Scope, kind: Kind, value: object, key?: string) {
    const refresh = () => this.client.invalidateQueries({ queryKey: ["beacon", scope] });
    try {
      await this.request(kind, scope, undefined, value, key);
    } catch (error) {
      void refresh();
      throw error;
    }
    await refresh();
  }
  settings(scope: Scope, signal?: AbortSignal) {
    return this.request<Settings>("settings", scope, signal);
  }
  settingsChanges(scope: Scope, cursor: string, signal?: AbortSignal) {
    return this.request<{ items: SettingsChange[]; next_cursor?: string }>("settings/changes", { ...scope, ...(cursor && { cursor }) }, signal);
  }
  // Saving replaces all the rules, and only those of the revision that was read.
  async saveSettings(scope: Scope, rules: Rules, revision: string) {
    const refresh = () => Promise.all([this.client.invalidateQueries({ queryKey: ["beacon", scope, "settings"] }), this.client.invalidateQueries({ queryKey: ["operator"] })]);
    try {
      await this.request("settings", scope, undefined, { ...rules, revision });
    } catch (error) {
      void refresh();
      throw error;
    }
    await refresh();
  }
  funnel(scope: Scope, params: Funnel, signal?: AbortSignal) {
    return this.request<Report>("funnel", scope, signal, params);
  }
  refresh() {
    return this.client.invalidateQueries();
  }
}

// datetime-local represents the operator's wall clock. Persist an instant.
export function localTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}
export function timestamp(value: string) {
  return value ? new Date(value).toISOString() : "";
}
// submitted is the instant of an edited field. One left as it was keeps the
// saved instant, which its wall clock cannot name in the hour that daylight
// saving repeats.
export function submitted(value: string, saved = "") {
  return value === localTime(saved) ? saved : timestamp(value);
}
export function sourceName(entries: Source[], id: string) {
  return entries.find((item) => item.id === id)?.name ?? id;
}
export function liveness(status: Status, start = "", end = "", now = Date.now()) {
  if (status !== "active") return status;
  if (end && Date.parse(end) <= now) return "expired";
  return start && Date.parse(start) > now ? "scheduled" : "active";
}
export function canExport(link: Link, campaigns: Campaign[], now = Date.now()) {
  const campaign = campaigns.find((item) => item.id === link.campaign);
  return (
    liveness(link.status, "", link.expires_at, now) === "active" &&
    !!campaign &&
    liveness(campaign.status, campaign.starts_at, campaign.ends_at, now) === "active"
  );
}
// destinationProblem is why Beacon would refuse a landing page, or undefined.
export function destinationProblem(value: string): "https" | "parts" | "long" | undefined {
  if (!/^https:\/\/[^/]/i.test(value) || !URL.canParse(value)) return "https";
  const url = new URL(value);
  if (/[?#\\\s]/.test(value) || url.username || url.password) return "parts";
  if (new TextEncoder().encode(value).length > 2000) return "long";
}
// eventProblem is why Beacon would refuse the two lists of names, or undefined.
export function eventProblem(events: string[], conversions: string[]): { kind: "name" | "reserved" | "both"; name: string } | { kind: "many" } | undefined {
  if (events.length > 50 || conversions.length > 50) return { kind: "many" };
  for (const name of [...events, ...conversions]) {
    if (name === "redirect" || name === "login") return { kind: "reserved", name };
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(name)) return { kind: "name", name };
  }
  const name = events.find((item) => conversions.includes(item));
  return name === undefined ? undefined : { kind: "both", name };
}
