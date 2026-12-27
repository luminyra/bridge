import { createContext, useEffect, useState } from "react";

import { main } from "@/lib/sessions";
import { names, type Name } from "@/places";

// Keep only service names, never record addresses, search terms or credentials.
// The caller intersects these preferences with today's visible services.
function key() {
  const { iss, sub } = main.claims();
  return `deck.shortcuts.${iss}.${sub}`;
}

type Shortcuts = { favorites: Name[]; recent: Name[] };
function read(): Shortcuts {
  try {
    const stored = JSON.parse(localStorage.getItem(key()) ?? "{}");
    const valid = (list: unknown): Name[] => Array.isArray(list) ? [...new Set(list.filter((n) => names.includes(n)))] : [];
    return { favorites: valid(stored.favorites), recent: valid(stored.recent).slice(0, 4) };
  } catch {
    return { favorites: [], recent: [] };
  }
}

export function useShortcuts(current?: Name) {
  const [saved, set] = useState(read);
  useEffect(() => {
    if (current) set((value) => value.recent[0] === current ? value : {
      ...value, recent: [current, ...value.recent.filter((s) => s !== current)].slice(0, 4),
    });
  }, [current]);
  useEffect(() => {
    try { localStorage.setItem(key(), JSON.stringify(saved)); } catch { /* Storage is optional. */ }
  }, [saved]);
  const toggle = (name: Name) => set(({ favorites, recent }) => ({
    recent, favorites: favorites.includes(name) ? favorites.filter((s) => s !== name) : [...favorites, name],
  }));
  return { ...saved, toggle };
}

export const Shortcuts = createContext<ReturnType<typeof useShortcuts>>({ favorites: [], recent: [], toggle: () => {} });
