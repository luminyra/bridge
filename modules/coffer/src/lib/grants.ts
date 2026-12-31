import type { Grant } from "./api";

// overlaps says whether another grant lets the machine go on with some of what
// a grant lets it do.
export const overlaps = (g: Grant, other: Grant): boolean =>
  other.id !== g.id &&
  other.live &&
  other.subject === g.subject &&
  other.action === g.action &&
  Object.entries(g.constraints).every(([name, values]) => values.some((v) => other.constraints[name]?.some((w) => w.value === v.value)));
