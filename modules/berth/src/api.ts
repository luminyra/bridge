import type { Connection } from "@luminyra/console/embed";
import { BerthClient, HttpError, type Berth as BerthSdk } from "@luminyra/berth";
import { mutations } from "@luminyra/console/lib/cache";
import { QueryClient } from "@tanstack/react-query";
import { sdkHttpOptions } from "../../../src/lib/sdk.ts";

export type Identity = { userId: string; appId: string; admin: boolean; operator: boolean; organizationId?: string; organizationRoles?: string[]; consoleApp?: string };
export type Plugin = {
  id: string;
  name: string;
  summary: string;
  summaries?: Record<string, string>;
  package: string;
  kind: string;
  runtime: string;
  latestVersion: string;
  icon?: string;
  publisher?: PublisherInfo | null;
  suspended?: boolean;
};
// Everything of a content plugin and its publisher was written by whoever
// submitted it, except what an admin of the app decided: official and verified.
export type PublisherInfo = { id: string; name: string; official: boolean; verified: boolean };
export type ContentFile = { path: string; size: number; sha256: string };
export type Tool = { name: string; description: string; permission: string; readOnly: boolean; inputSchemaJson: string };
export type Version = {
  pluginId: string;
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
  files?: ContentFile[];
  hasScripts?: boolean;
  digest?: string;
  releaseNote?: string;
  publisher?: PublisherInfo | null;
  submitTime?: string | null;
  reviewTime?: string | null;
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
  // reason is who asked for what, until a denial or a withdrawal says why.
  reason: string;
  // resultJson is the tool's result after an approved run, as MCP has it.
  resultJson?: string;
  decidedBy: string;
  createTime: string;
  expireTime: string;
};

// failure is what an approved call that failed says went wrong.
export function failure({ resultJson, state }: Pick<Approval, "resultJson" | "state">): string {
  try {
    const { content } = JSON.parse(resultJson ?? "") as { content?: { type: string; text?: string }[] };
    return content?.flatMap((c) => (c.type === "text" && c.text ? [c.text] : [])).join("\n") || state;
  } catch {
    return state;
  }
}
export type ApprovalScope = "pending" | "history" | "app";
export type ApprovalQuery = { scope: ApprovalScope; callerId?: string; state?: string; cursor?: string; limit: number };
export type ApprovalPage = { approvals?: Approval[]; nextCursor?: string; paginationSupported?: boolean };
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
// previous is the newest other approved version, which only the answer for one
// submission has.
export type AppSubmission = { plugin: Plugin; version: Version; previous?: Version | null };
export type SubmissionFile = { path: string; text?: string; data?: string };
export type Finding = { code: string; path: string; detail: string };
export type Publisher = PublisherInfo & { userId: string; suspended: boolean; createTime: string };
export type Report = {
  id: string;
  pluginId: string;
  pluginName: string;
  userId: string;
  reason: string;
  note: string;
  state: string;
  resolveNote: string;
  resolvedBy: string;
  createTime: string;
  resolveTime?: string | null;
};
export type MarketSettings = {
  submissionsOpen: boolean;
  maxPackageBytes: number;
  maxPluginsPerPublisher: number;
  maxPendingPerPublisher: number;
  reservedWords?: string[];
  scriptModules?: string[];
  // Counts the changes. Saving sends back the one that was read.
  revision?: string;
};
export type HostedStatus = {
  mode: string;
  isolation: string;
  network: string;
  max_cells: number;
  idle_seconds: number;
  local_cells: number;
  active_calls: number;
  shared?: { cells: number; instances: number; busy_cells: number; jobs: number; healthy: boolean };
};
export type HostedReapResult = { local_cells: number; shared_cells: number };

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
  readonly client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 3000 }, mutations } });
  private readonly transport: ReturnType<typeof sdkHttpOptions>;
  private readonly sdk: BerthClient;
  constructor(connection: Pick<Connection, "server" | "bearer" | "expired"> & { signedIn?: () => boolean }) {
    this.transport = sdkHttpOptions(connection);
    this.sdk = new BerthClient(this.transport);
  }
  async request<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
    const standard = this.standardRequest(path, method, body, signal);
    if (standard) return await this.callSdk(standard, path.includes("/credentials/")) as T;
    const token = await this.transport.accessToken();
    const response = await this.transport.fetch(new URL("v1/" + path, this.transport.baseUrl), {
      method,
      signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { Authorization: "Bearer " + token, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: JSON.stringify(body),
    });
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
  private standardRequest(path: string, method: string, body: unknown, signal?: AbortSignal): (() => Promise<unknown>) | undefined {
    if (path.startsWith("console/")) return;
    const [route, search] = path.split("?", 2);
    const parts = route.split("/").map(decodeURIComponent);
    const query = Object.fromEntries(new URLSearchParams(search));
    const input = body && typeof body === "object" ? body : {};
    if (parts[0] === "plugins" && method === "GET" && parts.length === 1)
      return () => this.sdk.listPlugins({}, signal);
    if (parts[0] === "plugins" && method === "GET" && parts.length === 2)
      return () => this.sdk.getPlugin({ pluginId: parts[1] }, signal);
    if (parts[0] === "installs" && method === "GET" && parts.length === 1)
      return () => this.sdk.listInstalls(query.organizationId ? { organizationId: query.organizationId } : {}, signal);
    if (parts[0] === "installs" && method === "POST" && parts.length === 1)
      return () => this.sdk.installPlugin(input as BerthSdk.InstallPluginRequest, signal);
    if (parts[0] === "installs" && parts.length === 2 && method === "PATCH")
      return () => this.sdk.updateInstall({ ...input, installId: parts[1] } as BerthSdk.UpdateInstallRequest, signal);
    if (parts[0] === "installs" && parts.length === 2 && method === "DELETE")
      return () => this.sdk.uninstallPlugin({ installId: parts[1] }, signal);
    if (parts[0] === "installs" && parts.length === 4 && parts[2] === "credentials") {
      if (method === "PUT")
        return () => this.sdk.setCredential({ ...input, installId: parts[1], name: parts[3] } as BerthSdk.SetCredentialRequest, signal);
      if (method === "DELETE")
        return () => this.sdk.deleteCredential({ installId: parts[1], name: parts[3] }, signal);
    }
    if (parts[0] === "installs" && parts.length === 2 && parts[1].endsWith(":authorize") && method === "POST") {
      const installId = parts[1].slice(0, -":authorize".length);
      return () => this.sdk.startAuthorization({ ...input, installId } as BerthSdk.StartAuthorizationRequest, signal);
    }
    if (parts[0] === "installs" && parts.length === 3 && parts[2] === "tools" && method === "GET")
      return () => this.sdk.listInstallTools({ installId: parts[1] }, signal);
    if (parts[0] === "installs" && parts.length === 4 && parts[2] === "pages" && parts[3].endsWith(":open") && method === "POST") {
      const pageId = parts[3].slice(0, -":open".length);
      return () => this.sdk.openPage({ installId: parts[1], pageId }, signal);
    }
    if (parts[0] === "approvals" && method === "GET" && parts.length === 1) {
      const approvalInput: BerthSdk.ListApprovalsRequest = {
        ...(query.all === undefined ? {} : { all: query.all === "true" }),
        ...(query.limit === undefined ? {} : { limit: Number(query.limit) }),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        ...(query.callerId === undefined ? {} : { callerId: query.callerId }),
        ...(query.state === undefined ? {} : { state: query.state as BerthSdk.ApprovalState }),
      };
      return () => this.sdk.listApprovals(approvalInput, signal);
    }
    if (parts[0] === "approvals" && method === "POST" && parts.length === 2 && parts[1].endsWith(":decide")) {
      const approvalId = parts[1].slice(0, -":decide".length);
      return () => this.sdk.decideApproval({ ...input, approvalId } as BerthSdk.DecideApprovalRequest, signal);
    }
  }
  private async callSdk<T>(run: () => Promise<T>, credentialPath = false) {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      const detail = error.details as { error?: { message?: string }; title?: string } | undefined;
      const message = credentialPath ? undefined : detail?.error?.message || detail?.title || error.message;
      throw new BerthError(error.status, message || "HTTP " + error.status);
    }
  }
  async listInstalls(signal?: AbortSignal) {
    return (await this.callSdk(() => this.sdk.listInstalls({}, signal))).installs as Install[] ?? [];
  }
  async listTools(id: string, signal?: AbortSignal) {
    return (await this.callSdk(() => this.sdk.listInstallTools({ installId: id }, signal))).tools as Tool[] ?? [];
  }
  async approvalPage({ scope, callerId, state, cursor, limit }: ApprovalQuery, signal?: AbortSignal) {
    const path = scope === "app" ? "console/app/approvals" : "approvals";
    const legacy = new URLSearchParams({ limit: String(limit) });
    if (scope === "history") legacy.set("all", "true");
    const params = new URLSearchParams(legacy);
    if (callerId) params.set("callerId", callerId);
    if (state) params.set("state", state);
    if (cursor) params.set("cursor", cursor);
    const read = (p: URLSearchParams) => this.request<ApprovalPage>(path + "?" + p, "GET", undefined, signal);
    let answer: ApprovalPage;
    try { answer = await read(params); }
    catch (error) {
      // Some older gateways reject unknown query fields. Only retry a first
      // page read, through the same authorized endpoint, on a parameter error.
      if (!(error instanceof BerthError) || error.status !== 400 || cursor || params.size === legacy.size) throw error;
      answer = await read(legacy);
      if (answer.paginationSupported) throw error;
    }
    const rows = answer.approvals ?? [];
    const expected = scope === "pending" ? "APPROVAL_STATE_PENDING" : state;
    return {
      items: rows.filter(a => (!callerId || a.callerId === callerId) && (!expected || a.state === expected)),
      next: answer.paginationSupported ? answer.nextCursor : undefined,
      // Without a continuation contract, hitting the limit cannot prove this
      // was the last page, even when the local filter found nothing.
      limited: !answer.paginationSupported && rows.length >= limit,
    };
  }
  async updateInstall(install: Install, patch: Partial<Install> & { clearAgents?: string[] }) {
    await this.callSdk(() => this.sdk.updateInstall({ installId: install.id, ...patch, revision: install.revision } as BerthSdk.UpdateInstallRequest));
  }
  async decide(id: string, approve: boolean, reason: string, decidedBy?: string) {
    const prefix = decidedBy ? "console/app/" : "";
    const result = await this.request<Approval>(prefix + "approvals/" + segment(id) + ":decide", "POST", { approve, reason, ...(decidedBy ? { decidedBy } : {}) });
    if (result?.state === "APPROVAL_STATE_FAILED") throw new Error(failure(result));
  }
  async hostedStatus(signal?: AbortSignal) {
    return this.request<HostedStatus>("console/hosted", "GET", undefined, signal);
  }
  async reapHosted(signal?: AbortSignal) {
    return this.request<HostedReapResult>("console/hosted:reap", "POST", {}, signal);
  }
  refresh() {
    return this.client.invalidateQueries();
  }
}
