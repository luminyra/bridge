import type { Cursor } from "@luminyra/console/data-table/data-table";
import { infiniteQueryOptions, queryOptions, useInfiniteQuery } from "@tanstack/react-query";

import { api, type AuditEvent, type Credential, type Grant, type Invocation, type Page } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { organizations } from "@/lib/ward";

// How many rows a page of a table has, which is one page of the API.
export const pageSize = 25;

// Machines ask at any time: what waits for a decision is read again this
// often while the page is in view.
const often = 15_000;

// coffer's lists come in pages, each with the cursor of the next. The audit
// calls its entries events.
function pages<T>(key: readonly unknown[], load: (page: { cursor?: string; limit?: number }) => Promise<{ items?: T[]; events?: T[]; next?: string }>, refetchInterval?: number, limit = pageSize) {
  return infiniteQueryOptions({
    queryKey: key,
    queryFn: async ({ pageParam }) => {
      const r = await load({ limit, cursor: pageParam || undefined });
      return { items: r.items ?? r.events ?? [], next: r.next ?? "" };
    },
    initialPageParam: "",
    getNextPageParam: (last) => last.next || undefined,
    refetchInterval,
    // What is read again by itself is also read again as its page opens.
    ...(refetchInterval && { staleTime: 0 }),
  });
}

// usePages reads such a list as a table's cursor.
export function usePages<T>(options: ReturnType<typeof pages<T>>): { cursor: Cursor<T>; error: Error | null; loading: boolean } {
  const q = useInfiniteQuery(options);
  return {
    cursor: { pages: q.data?.pages.map((p) => p.items) ?? [], hasMore: q.hasNextPage, loading: q.isFetching, load: () => q.fetchNextPage() },
    error: q.error,
    loading: q.isPending,
  };
}

// The most that a page of the API holds, for what the forms offer to pick.
export const most = 200;

type Filter = Record<string, string | undefined>;

function filters(filter: Filter) {
  return Object.fromEntries(Object.entries(filter).filter(([, value]) => value !== ""));
}

export const organizationsQuery = queryOptions({ queryKey: qk.organizations(), queryFn: organizations, staleTime: 60_000 });
export const providersQuery = queryOptions({ queryKey: qk.providers(), queryFn: () => api((c) => c.providers()), staleTime: 300_000 });

export const approvalsQuery = pages<Invocation>(qk.approvals(), (page) => api((c) => c.approvals(page)), often);
export const invocationsQuery = (filter: Filter) => pages<Invocation>(qk.invocations(filter), (page) => api((c) => c.invocations({ ...filters(filter), ...page })));
export const unreviewedQuery = queryOptions({ queryKey: qk.unreviewed(), queryFn: () => api((c) => c.invocations({ state: "unknown", reviewed: false, limit: 5 })), refetchInterval: 60_000 });

// The newest calls that failed, for a glance at the last few days.
export const failedQuery = queryOptions({ queryKey: qk.failed(), queryFn: () => api((c) => c.invocations({ state: "failed", limit: pageSize })), refetchInterval: 60_000 });

// An invocation that may still change is read again while it is in view.
export const invocationQuery = (id: string) =>
  queryOptions({
    queryKey: qk.invocation(id),
    queryFn: () => api((c) => c.invocation(id)),
    refetchInterval: (q) => (["waiting", "approved", "pending"].includes(q.state.data?.state ?? "") ? often : false),
  });

export const credentialsQuery = pages<Credential>(qk.credentials(), (page) => api((c) => c.credentials(page)));
export const credentialChoicesQuery = pages<Credential>([...qk.credentials(), "choices"], (page) => api((c) => c.credentials(page)), undefined, most);
export const credentialSampleQuery = queryOptions({ queryKey: qk.allCredentials(), queryFn: () => api((c) => c.credentials({ limit: most })) });
export const allCredentialsQuery = { ...credentialSampleQuery, select: (page: Page<Credential>) => page.items };
export const credentialQuery = (id: string) => queryOptions({ queryKey: qk.credential(id), queryFn: () => api((c) => c.credential(id)) });

export const grantsQuery = (filter: Filter) => pages<Grant>(qk.grants(filter), (page) => api((c) => c.grants({ ...filters(filter), ...page })));
export const allGrantsQuery = queryOptions({ queryKey: qk.allGrants(), queryFn: () => api((c) => c.grants({ limit: most })).then((p) => p.items), staleTime: 60_000 });
// subjectGrantsQuery is what one machine may do, as far as a page of the API has
// it.
export const subjectGrantsQuery = (subject: string) => queryOptions({ queryKey: qk.subjectGrants(subject), queryFn: () => api((c) => c.grants({ subject, limit: most })).then((p) => p.items) });

export const auditQuery = (filter: Filter) => pages<AuditEvent>(qk.audit(filter), (page) => api((c) => c.audit({ ...filters(filter), ...page })));
