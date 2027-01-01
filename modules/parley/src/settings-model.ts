export type Limits = { maxParticipants: number; maxInvitations: number };
type Range = { min: number; max: number };
export type Change = {
  revision: number;
  changedAt: string;
  actor: string;
  oldMaxParticipants: number;
  newMaxParticipants: number;
  oldMaxInvitations: number;
  newMaxInvitations: number;
};
export type SettingsPage = {
  settings: Limits & { revision: number };
  ranges: Record<keyof Limits, Range>;
  changes: Change[];
  canChange: boolean;
};

// within reads a whole number in the range as typed, or undefined.
export function within(typed: string, { min, max }: Range): number | undefined {
  const text = typed.trim();
  if (!/^\d+$/.test(text)) return undefined;
  const n = Number(text);
  return n >= min && n <= max ? n : undefined;
}
