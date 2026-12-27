import { defineModule, SessionGate, useHost } from "@luminyra/console/embed";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type AnyRouter, RouterProvider } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SessionProvider, useSession } from "@/context/session";
import { Home } from "@/features/embed/home";
import { Person } from "@/features/embed/person";
import { texts } from "@/i18n";
import { connect, me, settled } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { product, queryClient } from "@/own";
import { makeRouter } from "@/router";

function Session({ children }: { children: ReactNode }) {
  const host = useHost();
  const who = useQuery({ queryKey: qk.me("host"), queryFn: () => me(host?.probe?.("/v1/admin/operator")), staleTime: Infinity });
  return <SessionGate query={who}>{(me) => <SessionProvider session={{ config: settled(), me, signOut: host!.signOut }} readAt={who.dataUpdatedAt}>{children}</SessionProvider>}</SessionGate>;
}

function View({ router }: { router: AnyRouter }) {
  const session = useSession();
  const queryClient = useQueryClient();
  return <RouterProvider router={router} context={{ session, queryClient }} />;
}

export default defineModule({ product, texts, connect, client: queryClient, router: makeRouter, Session, View, Home, Person, apps: () => me().then((who) => who.apps.map((a) => ({ id: a.appId, name: a.name || a.appId }))) });
