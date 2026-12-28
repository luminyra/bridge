import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { type AnyRouter, Outlet, type ParsedLocation, type RouteComponent, useChildMatches, useMatches, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { type ComponentProps, createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";

import { FinderContext, useHost } from "./lib/host";
import { Dialog, DialogContent } from "./ui/dialog";

// A record, such as one payment, opens in a dialog over the list it is in. It
// is a route under the list's, so it has an address of its own: a link to it
// opens the list with the dialog over it, and Back closes it.
//
//   createRoute({ path: "/payments", component: withRecords(lazyRouteComponent(…)) })
//     .addChildren([createRoute({ path: "$payment", ...record(lazyRouteComponent(…)) })])

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    // record marks a route that is drawn in a dialog over its parent's page.
    record?: boolean;
    // embeds marks a route whose page is another console, which knows by itself
    // whether a record is open.
    embeds?: boolean;
  }
}

// Whether a part stands in a record's dialog, or on a page that has one open.
type Spot = "page" | "under" | "record";
const SpotContext = createContext<Spot>("page");

// CloseContext closes the record that is open.
const CloseContext = createContext<() => void>(() => {});

// NoticesContext is what the Shell says above every page. A record covers the
// page, so its dialog says it too.
export const NoticesContext = createContext<ReactNode>(null);

export const useInRecord = () => useContext(SpotContext) === "record";
export const useUnderRecord = () => useContext(SpotContext) === "under";
export const useCloseRecord = () => useContext(CloseContext);

type Loaded = RouteComponent & { preload?: () => Promise<unknown> | undefined };

// loadedWith lets the router load a page's chunk ahead, as it would without
// what is drawn around it.
function loadedWith(drawn: () => ReactNode, page: Loaded): RouteComponent {
  return Object.assign(drawn, { preload: async () => void (await page.preload?.()) }) as RouteComponent;
}

// behind is where in a history a page without a record over it was last shown,
// by the console that stands alone or by any of those on one page. Closing a record goes back there, however many records were
// opened from one another since; one that was opened by its address alone
// closes to its list.
const behind = new WeakMap<object, number>();

function useSharedHistory(): object {
  const { history } = useRouter();
  return useHost()?.history ?? history;
}

// useBehind keeps that; the Shell calls it, as it is around every page.
export function useBehind() {
  const history = useSharedHistory();
  // The address changes before the page does: this is the one that is shown.
  const index = useRouterState({ select: (s) => s.resolvedLocation?.state.__TSR_index });
  const open = useMatches({ select: (m) => m.some((r) => r.staticData.record || r.staticData.embeds) });
  useEffect(() => {
    if (!open && index !== undefined) behind.set(history, index);
  }, [history, open, index]);
}

// withRecords is a list's page with room for the record that is open. A list at
// / has an id in place of the path, and a child at / without a component: the
// router puts nothing under the index itself.
// The list
// stays as it was: its filters, its place and what it has read.
export function withRecords(List: Loaded): RouteComponent {
  return loadedWith(function Records() {
    const router = useRouter();
    const history = useSharedHistory();
    const navigate = useNavigate();
    const open = useChildMatches({ select: (m) => m.some((r) => r.staticData.record) });
    const path = usePagePath();
    const close = useMemo(
      () => () => {
        const from = behind.get(history);
        const at = router.state.location.state.__TSR_index;
        if (from !== undefined && from < at) router.history.go(from - at);
        else void navigate({ to: path as "/", search: true as never, replace: true, resetScroll: false });
      },
      [router, history, navigate, path],
    );
    return (
      <CloseContext value={close}>
        <SpotContext value={open ? "under" : "page"}>
          <List />
        </SpotContext>
        <Outlet />
      </CloseContext>
    );
  }, List);
}

// record is what makes a route a record's: spread it into createRoute.
export function record(Page: Loaded) {
  return {
    staticData: { record: true },
    component: loadedWith(function Record() {
      return (
        <RecordDialog>
          <Page />
        </RecordDialog>
      );
    }, Page),
  };
}

// RecordDialog is as wide as a page of facts needs, and scrolls within. It
// closes by leaving the address, so that whatever keeps somebody from leaving
// a page with something unsaved keeps the dialog open too.
function RecordDialog({ children }: { children: ReactNode }) {
  const close = useCloseRecord();
  const body = useRef<HTMLDivElement>(null);
  const searching = !!useContext(FinderContext)?.open;
  const notices = useContext(NoticesContext);
  const router = useRouter();
  // The dialog goes away with its route, so it gives the focus back itself: to
  // the link that leads here. A table draws its cells anew, so the link is
  // looked for by its address.
  const [href] = useState(() => router.history.createHref(router.state.location.href));
  useEffect(() => () => void setTimeout(() => {
    const at = document.activeElement;
    if (at && at !== document.body) return;
    [...document.querySelectorAll("a")].find((a) => a.getAttribute("href") === href)?.focus({ preventScroll: true });
  }), [href]);
  return (
    // A search opened by shortcut and a record are separate dialog roots.
    // Only the topmost dialog owns keyboard focus and accessibility while
    // searching. Keep the record mounted to preserve its form and scroll.
    <Dialog open={!searching} onOpenChange={(open) => !open && !searching && close()}>
      <DialogContent keepMounted initialFocus={body} className="flex max-h-[92svh] flex-col gap-0 overflow-hidden bg-background p-0 sm:max-w-[min(64rem,calc(100%-3rem))]">
        {/* Room for the button that closes it, which nothing scrolls under. */}
        <div className="h-14 shrink-0" />
        <SpotContext value="record">
          {/* It takes the focus, so that the keyboard scrolls one without a control. */}
          <div ref={body} tabIndex={0} data-slot="record" className="@container/record min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pt-0 outline-none sm:p-6 sm:pt-0">
            {notices}
            {children}
          </div>
        </SpotContext>
      </DialogContent>
    </Dialog>
  );
}

// Heading is a page's h1, or the title of the dialog that a record is in.
export function Heading({ className, ...props }: ComponentProps<"h1">) {
  if (useInRecord()) return <DialogPrimitive.Title className={cn(className)} {...props} />;
  return <h1 className={className} {...props} />;
}

// usePagePath is the address of the page without the record open over it: what
// the page is drawn anew by.
export const usePagePath = () => useMatches({ select: (m) => m.findLast((r) => !r.staticData.record)?.pathname ?? "/" });

// scrolls is a router's scrollRestoration: opening a record leaves the list
// under it where it is.
export const scrolls = (router: () => AnyRouter) => ({ location }: { location: ParsedLocation }) => !router().matchRoutes(location).some((m) => m.staticData.record);
