// Setting an app up takes several calls to several services, any of which may
// fail. What was done is kept, so that trying again does the rest alone.

export interface Ways<N extends string> {
  // close has ward let nobody sign up to the app.
  close: () => Promise<unknown>;
  // makeKey makes a key of the app at ward that only reads.
  makeKey: () => Promise<string>;
  serve: (name: N) => Promise<unknown>;
  giveKey: (name: N, key: string) => Promise<unknown>;
}

export interface Plan<N extends string> {
  close: boolean;
  icon?: () => Promise<unknown>;
  // key says that the services get a key of the app at ward.
  key: boolean;
  services: N[];
}

export type StepID<N extends string> = "close" | "icon" | "makeKey" | `serve ${N}` | `giveKey ${N}`;

export interface Step {
  state: "waiting" | "running" | "done" | "failed";
  error?: string;
}

export type Progress<N extends string> = Partial<Record<StepID<N>, Step>>;

export function stepsOf<N extends string>({ close, icon, key, services }: Plan<N>): StepID<N>[] {
  const withKey = key && services.length > 0;
  return [...(close ? ["close" as const] : []), ...(icon ? ["icon" as const] : []), ...(withKey ? ["makeKey" as const] : []), ...services.flatMap((n): StepID<N>[] => [`serve ${n}`, ...(withKey ? [`giveKey ${n}` as const] : [])])];
}

// runner does the steps of a plan in turn and tells of each. A service that
// fails holds up no other, but gets no key. The key stays in here, and is gone
// with the page.
export function runner<N extends string>(ways: Ways<N>, plan: Plan<N>, tell: (progress: Progress<N>) => void): () => Promise<boolean> {
  const steps = stepsOf(plan);
  let progress = Object.fromEntries(steps.map((id) => [id, { state: "waiting" }])) as Progress<N>;
  let key = "";
  const put = (id: StepID<N>, step: Step) => {
    progress = { ...progress, [id]: step };
    tell(progress);
  };
  const done = (id: StepID<N>) => progress[id]?.state === "done";
  const attempt = async (id: StepID<N>, what: () => Promise<unknown>) => {
    if (done(id)) return;
    put(id, { state: "running" });
    try {
      await what();
      put(id, { state: "done" });
    } catch (e) {
      put(id, { state: "failed", error: e instanceof Error ? e.message : String(e) });
    }
  };
  return async () => {
    for (const id of steps) if (!done(id)) put(id, { state: "waiting" });
    if (plan.close) {
      await attempt("close", ways.close);
      if (!done("close")) return false;
    }
    if (plan.icon) await attempt("icon", plan.icon);
    if (steps.includes("makeKey")) await attempt("makeKey", async () => { key = await ways.makeKey(); });
    for (const name of plan.services) {
      await attempt(`serve ${name}`, () => ways.serve(name));
      if (steps.includes(`giveKey ${name}`) && key && done(`serve ${name}`)) await attempt(`giveKey ${name}`, () => ways.giveKey(name, key));
    }
    return steps.every(done);
  };
}
