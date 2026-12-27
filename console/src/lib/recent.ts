// A Place is an address the command palette opens. One with a title is kept
// as opened recently.
export interface Place {
  title?: string;
  sub?: string;
  path: string;
  search?: Record<string, string>;
}

const most = 5;

// Older consoles saved object names and addresses without an account scope.
// Discard those records, including for services the operator cannot open now.
export function removeLegacyHistory(names: readonly string[]) {
  try {
    for (const name of names) localStorage.removeItem(`${name}.recent`);
  } catch {
    // Storage may be unavailable. The palette never reads from it.
  }
}

const same = (a: Place, b: Place) => a.path === b.path && JSON.stringify(a.search ?? {}) === JSON.stringify(b.search ?? {});

export function remember(recent: Place[], place: Place) {
  return [place, ...recent.filter((p) => !same(p, place))].slice(0, most);
}
