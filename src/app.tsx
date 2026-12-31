import { Booting, Leaving } from "@luminyra/console/booting";
import { ErrorAlert } from "@luminyra/console/error-alert";
import { callback } from "@luminyra/console/lib/ward";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { type Session, SessionContext } from "@/context/session";
import { Login } from "@/features/auth/login";
import { loadConfig } from "@/lib/load-config";
import { answered, forgetAll, main, onServiceEnd, providerOf, sessionOf, signedIn as hasSession } from "@/lib/sessions";
import type { Name } from "@/places";
import { router } from "@/router";

// expire ends a session that ward no longer renews; App sets it while
// someone is signed in.
let expire: (() => void) | null = null;

export function expireSession() {
  const end = expire;
  expire = null;
  end?.();
}

// The query ward sent the browser back with, read once as the page loads.
const returned = callback();

// App reads config.json, finishes a sign-in at ward and shows the console.
// Whoever is not signed in goes to ward's login page at once; a page of
// deck's own shows only when that did not work. What somebody may do is
// each service's to say (context/services).
export function App() {
  const { t } = useTranslation();
  const client = useQueryClient();
  useLayoutEffect(() => onServiceEnd((name) => {
    client.setQueryData(["who", name], { over: true });
  }), [client]);
  const config = useQuery({ queryKey: ["config"], queryFn: loadConfig, staleTime: Infinity, retry: false });
  const back = useQuery({
    queryKey: ["ward-callback"],
    // A sign-in for a service with an app of its own ends on that service's
    // page, which says so if it failed.
    queryFn: async (): Promise<{ name?: Name; error?: Error }> => {
      const name = answered(config.data!, returned!);
      const finished = (name ? sessionOf(config.data!, name) : main).finish(returned!);
      if (!name) return finished.then(() => ({}));
      return finished.then(() => ({ name }), (error: Error) => ({ name, error }));
    },
    enabled: !!returned && config.isSuccess,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const login = useMutation({ mutationKey: ["me", "ward"], gcTime: 0, meta: { inline: true }, mutationFn: () => {
    forgetAll();
    return main.signIn(providerOf(config.data!));
  } });
  // over is a session that ended while the page was open; halted keeps deck
  // from going to ward by itself.
  const [over, setOver] = useState(false);
  const [halted, setHalted] = useState(false);
  const ready = config.isSuccess && (!returned || back.isFetched);
  const signedIn = ready && !over && hasSession(config.data);
  useEffect(() => {
    if (!signedIn) return;
    expire = () => {
      // One that ends right after ward gave it would end again.
      if (returned && performance.now() < 60_000) setHalted(true);
      forgetAll();
      setOver(true);
    };
    return () => {
      expire = null;
    };
  }, [signedIn]);

  // Signing out goes through ward, or its sign-on would let the browser
  // straight back in.
  const signOut = async () => {
    // Read before the tokens go. The session ends here whether ward answers
    // or not.
    const elsewhere = main.signOutURL();
    setHalted(true);
    forgetAll();
    setOver(true);
    const url = await elsewhere;
    if (url) window.location.assign(url);
  };

  const failure = login.error ?? back.error;
  const leaving = ready && !signedIn && !halted && !failure;
  const gone = useRef(false);
  const { mutate: leave } = login;
  useEffect(() => {
    if (!leaving || gone.current) return;
    gone.current = true;
    leave();
  }, [leaving, leave]);

  if (config.isError) return <ErrorAlert error={config.error} className="mx-auto mt-24 max-w-md" />;
  if (!ready) return <Booting />;
  if (leaving) return <Leaving />;
  if (!signedIn) {
    return (
      <Login
        host={new URL(config.data.issuer).host}
        pending={login.isPending || login.isSuccess}
        error={failure ? t("login.failed", { reason: failure.message }) : over ? t("login.expired") : undefined}
        onSignIn={() => login.mutate()}
      />
    );
  }
  const session: Session = { config: config.data, refused: back.data?.error && back.data.name ? { name: back.data.name, error: back.data.error } : undefined, signOut: () => void signOut(), expired: expireSession };
  return (
    <SessionContext value={session}>
      <RouterProvider router={router} />
    </SessionContext>
  );
}
