import type { App, User } from "./ward-api";

export interface Found {
  app: App;
  user: User;
}

// Ask is how users of an app are found at ward: one by their ID, or null, and
// those who sign in with something.
export interface Ask {
  byID: (app: string, id: string) => Promise<User | null>;
  bySignIn: (app: string, identifier: string) => Promise<User[]>;
}

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// onePerPool are apps whose users differ: apps that share a pool have the
// same ones, and the first stands for them.
export function onePerPool<T extends Pick<App, "poolId">>(apps: T[]): T[] {
  return apps.filter((a, i) => apps.findIndex((b) => b.poolId === a.poolId) === i);
}

// A pool can match the same user by both ID and sign-in identifier.
export async function lookInPool(ask: Ask, app: string, query: string): Promise<User[]> {
  const [one, others] = await Promise.all([uuid.test(query) ? ask.byID(app, query.toLowerCase()) : null, ask.bySignIn(app, query)]);
  return one ? [one, ...others.filter((u) => u.userId !== one.userId)] : others;
}

// look finds users among those of some apps: by their ID, or by what they sign
// in with. Apps that share their users are asked once.
export async function look(ask: Ask, apps: App[], query: string): Promise<Found[]> {
  const typed = query.trim();
  const all = await Promise.all(
    onePerPool(apps).map(async (app) => {
      return (await lookInPool(ask, app.appId, typed)).map((user) => ({ app, user }));
    }),
  );
  return all.flat();
}

// nameOf is what to call a user: their name, or what they sign in with.
export const nameOf = (u: Pick<User, "displayName" | "username" | "email" | "phone" | "userId">) => u.displayName || u.username || u.email || u.phone || u.userId.slice(0, 8);
