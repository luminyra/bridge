import { createContext, useEffect, useEffectEvent, useState } from "react";

import { main } from "@/lib/sessions";
import { names, type Name } from "@/places";

// Keep only service names. The caller intersects them with today's visible
// services. Reading the old combined key preserves preferences on upgrade.
type List = "favorites" | "recent";

function read(key: string, list: List, fallback: Name[] = []): Name[] {
  try {
    const value = localStorage.getItem(`${key}.${list}`);
    const stored = value === null ? JSON.parse(localStorage.getItem(key) ?? "{}")?.[list] : JSON.parse(value);
    const valid = Array.isArray(stored) ? [...new Set<Name>(stored.filter((n) => names.includes(n)))] : [];
    return list === "recent" ? valid.slice(0, 4) : valid;
  } catch {
    return fallback;
  }
}

function save(key: string, list: List, next: Name[]) {
  try { localStorage.setItem(`${key}.${list}`, JSON.stringify(next)); } catch { /* Storage is optional. */ }
}

export function useShortcuts(current?: Name) {
  const { iss, sub } = main.claims();
  const key = `deck.shortcuts.${iss}.${sub}`;
  const [favorites, setFavorites] = useState(() => read(key, "favorites"));
  const [recent, setRecent] = useState(() => read(key, "recent"));

  // A visit in one tab must never write back its old copy of the favorites.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === key + ".favorites") setFavorites(read(key, "favorites"));
      if (event.key === null || event.key === key + ".recent") setRecent(read(key, "recent"));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  const visit = useEffectEvent((name: Name) => {
    const saved = read(key, "recent", recent);
    if (saved[0] === name) return;
    const next = [name, ...saved.filter((s) => s !== name)].slice(0, 4);
    setRecent(next);
    save(key, "recent", next);
  });
  useEffect(() => {
    if (current) visit(current);
  }, [key, current]);

  const toggle = (name: Name) => {
    const saved = read(key, "favorites", favorites);
    const next = saved.includes(name) ? saved.filter((s) => s !== name) : [...saved, name];
    setFavorites(next);
    save(key, "favorites", next);
  };
  return { favorites, recent, toggle };
}

export const Shortcuts = createContext<ReturnType<typeof useShortcuts>>({ favorites: [], recent: [], toggle: () => {} });
