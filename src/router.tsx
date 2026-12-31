import { NotFound } from "@luminyra/console/not-found";
import { record, scrolls, withRecords } from "@luminyra/console/records";
import { type AnyRouter, createHashHistory, createRootRoute, createRoute, createRouter, lazyRouteComponent } from "@tanstack/react-router";
import { z } from "zod";

import { Layout } from "@/components/layout/layout";
import { ServicePage } from "@/features/service";
import { names } from "@/places";

// Routes live in the URL's hash, as in every console, so any static host
// serves one file for every page. Whatever is under a service's name is that
// console's own, which has a router of its own on the same history.
export const history = createHashHistory();

const root = createRootRoute({ component: Layout, notFoundComponent: NotFound });
const getParentRoute = () => root;

const apps = createRoute({ getParentRoute, path: "/apps", component: lazyRouteComponent(() => import("@/features/apps"), "AppsPage") });

const directory = createRoute({
  getParentRoute, path: "/services",
  validateSearch: z.object({ q: z.coerce.string().optional().catch(undefined) }),
  component: lazyRouteComponent(() => import("@/features/directory"), "Directory"),
});

const people = createRoute({
  getParentRoute, path: "/people",
  validateSearch: z.object({ q: z.coerce.string().optional().catch(undefined), app: z.string().optional().catch(undefined) }),
  component: withRecords(lazyRouteComponent(() => import("@/features/people"), "People")),
});

const routeTree = root.addChildren([
  createRoute({ getParentRoute, path: "/", component: lazyRouteComponent(() => import("@/features/home"), "HomePage") }),
  // An example of a service entry, on made-up orders: not in a build.
  ...(import.meta.env.DEV ? [createRoute({ getParentRoute, path: "/order-ops", component: lazyRouteComponent(() => import("@/features/order-ops"), "OrderOpsPage") })] : []),
  directory,
  apps,
  createRoute({ getParentRoute, path: "/apps/$app", validateSearch: z.object({ setup: z.string().optional().catch(undefined) }), component: lazyRouteComponent(() => import("@/features/apps/app"), "AppPage") }),
  people.addChildren([createRoute({ getParentRoute: () => people, path: "$app/$user", ...record(lazyRouteComponent(() => import("@/features/people/person"), "PersonPage")) })]),
  createRoute({ getParentRoute, path: "/$service/$", staticData: { embeds: true }, component: ServicePage }),
]);

// unsaved says whether the open page holds something typed that is not saved:
// whether it would have the browser ask before the tab is closed.
export const unsaved = () => history._getBlockers().some(({ enableBeforeUnload: asks = true }) => (typeof asks === "function" ? asks() : asks));

// serviceOf is the service whose console an address belongs to.
export const serviceOf = (pathname: string) => names.find((name) => pathname === `/${name}` || pathname.startsWith(`/${name}/`));

export const router = createRouter({
  routeTree,
  history,
  defaultPreload: "intent",
  // A console sees to its own pages.
  scrollRestoration: (at) => !serviceOf(at.location.pathname) && scrolls((): AnyRouter => router)(at),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
