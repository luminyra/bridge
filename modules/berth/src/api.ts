import type { Connection } from "@luminyra/console/embed";
import { QueryClient } from "@tanstack/react-query";

export type Identity = { userId: string; appId: string; admin: boolean; operator: boolean; organizationId?: string; organizationRoles?: string[] };
export type Plugin = {
  id: string;
  name: string;
  summary: string;
  summaries?: Record<string, string>;
  package: string;
  kind: string;
  runtime: string;
  latestVersion: string;
};
export type Tool = { name: string; description: string; permission: string; readOnly: boolean; inputSchemaJson: string };
export type Version = {
  version: string;
  integrity: string;
  review: string;
  reviewNote: string;
  tools?: Tool[];
  permissions?: string[];
  network?: string[];
  events?: string[];
  pages?: { id: string; title: string }[];
  credentials?: { name: string; label: string; kind: string; required: boolean }[];
  manifestJson: string;
};
export type Install = {
  id: string;
  pluginId: string;
  scope: string;
  ownerId: string;
  enabled: boolean;
  version: string;
  agentsDefault: boolean;
  agents?: Record<string, boolean>;
  options?: Record<string, unknown>;
  credentials?: string[];
  auth: string;
  toolPermissions?: Record<string, string>;
  revision: string;
};

export function managedOrganization(me?: Identity) {
  return me?.organizationRoles?.some((r) => r === "owner" || r === "admin") ? me.organizationId : undefined;
}

export function canManageInstall(i: Pick<Install, "scope" | "ownerId">, me?: Identity) {
  return !!i.ownerId && ((i.scope === "SCOPE_USER" && i.ownerId === me?.userId) ||
    (i.scope === "SCOPE_ORG" && i.ownerId === managedOrganization(me)));
}

export class BerthError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Approval = {
  id: string;
  pluginId: string;
  installId: string;
  tool: string;
  argumentsJson: string;
  callerId: string;
  ownerId: string;
  state: string;
  reason: string;
  decidedBy: string;
  createTime: string;
  expireTime: string;
};
export type Policy = { pluginId: string; allowed: boolean; pinnedVersion: string; toolPermissions?: Record<string, string> };
export type Source = { id: string; url: string; npmUrl: string; distUrl: string; trusted: boolean; syncTime: string; syncError: string };
export type Audit = {
  id: string;
  occurTime: string;
  actorKind: string;
  actorId: string;
  onBehalfOf: string;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: string;
  reason: string;
  attrsJson: string;
};

export function segment(id: string) {
  if (!id || id === "." || id === "..") throw new Error("Invalid ID");
  return encodeURIComponent(id);
}
export function authorizationURL(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    throw new Error("Invalid OAuth URL");
  return url.href;
}

export class Berth {
  readonly client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 3000 } } });
  private readonly connection: Pick<Connection, "server" | "bearer" | "expired">;
  constructor(connection: Pick<Connection, "server" | "bearer" | "expired"> & { signedIn?: () => boolean }) {
    this.connection = connection;
  }
  async request<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
    const token = await this.connection.bearer();
    const response = await fetch(new URL("v1/" + path, this.connection.server), {
      method,
      signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { Authorization: "Bearer " + token, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: JSON.stringify(body),
    });
    if (response.status === 401) this.connection.expired();
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      throw new BerthError(
        response.status,
        path.includes("/credentials/")
          ? "HTTP " + response.status
          : detail?.detail || detail?.message || detail?.error?.message || detail?.title || "HTTP " + response.status,
      );
    }
    const text = await response.text();
    return text ? JSON.parse(text) : (undefined as T);
  }
  async listInstalls(signal?: AbortSignal) {
    return (await this.request<{ installs?: Install[] }>("installs", "GET", undefined, signal)).installs ?? [];
  }
  async listTools(id: string, signal?: AbortSignal) {
    return (await this.request<{ tools?: Tool[] }>("installs/" + segment(id) + "/tools", "GET", undefined, signal)).tools ?? [];
  }
  async listApprovals(signal?: AbortSignal) {
    return (await this.request<{ approvals?: Approval[] }>("approvals?limit=100", "GET", undefined, signal)).approvals ?? [];
  }
  async updateInstall(install: Install, patch: Partial<Install> & { clearAgents?: string[] }) {
    await this.request("installs/" + segment(install.id), "PATCH", { ...patch, revision: install.revision });
  }
  async decide(id: string, approve: boolean, reason: string, decidedBy?: string) {
    const prefix = decidedBy ? "console/app/" : "";
    const result = await this.request<Approval>(prefix + "approvals/" + segment(id) + ":decide", "POST", { approve, reason, decidedBy });
    if (result?.state === "APPROVAL_STATE_FAILED") throw new Error(result.reason || result.state);
  }
  refresh() {
    return this.client.invalidateQueries();
  }
}
