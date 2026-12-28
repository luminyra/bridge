import { Activity, ArchiveX, Ban, CalendarClock, CalendarX, CheckCheck, CircleCheck, CircleDashed, CircleHelp, CirclePlus, CircleX, ClipboardCheck, Clock, CreditCard, FileInput, FileX, FlaskConical, Gauge, Hourglass, KeyRound, Layers, ListChecks, type LucideIcon, Pencil, Power, RefreshCw, RotateCcw, Send, ServerOff, ShieldCheck, ShieldOff, SkipForward, Trash2, UserRoundPen, Zap } from "lucide-react";

const states: Record<string, LucideIcon> = {
  all: Layers, open: Clock, upheld: ShieldCheck, dismissed: Ban,
  active: CircleCheck, closed: CircleCheck, trialing: Hourglass, incomplete: CircleDashed,
  past_due: CalendarClock, unpaid: CreditCard, canceled: Ban, incomplete_expired: CalendarX,
  pending: Clock, waiting: Hourglass, queued: ListChecks, running: Activity,
  accepted: CircleCheck, approved: ShieldCheck, ready: CircleCheck, success: CircleCheck,
  done: CircleCheck, sent: Send, delivered: CheckCheck, planned: ListChecks,
  failed: CircleX, denied: Ban, cancelled: Ban, expired: CalendarX, deleted: Trash2,
  skipped: SkipForward, throttled: Gauge, unknown: CircleHelp,
};

const actions: Record<string, LucideIcon> = {
  create: CirclePlus, update: Pencil, put: Pencil, delete: Trash2, disable: Ban,
  grant: ShieldCheck, revoke: ShieldOff, password: KeyRound, sync: RefreshCw,
  discard_draft: FileX, reset_draft: RefreshCw, forget_node: ServerOff,
  readmit: CircleCheck, update_profile: UserRoundPen, register: CirclePlus,
  versions: ListChecks, activate: Power, destroy: ArchiveX, test: FlaskConical,
  resolve: KeyRound, rekey: RefreshCw, submit: Send, request: Clock, approve: ShieldCheck,
  deny: Ban, claim: KeyRound, finish: CircleCheck, review: ClipboardCheck,
  import: FileInput, publish: Send, rollback: RotateCcw,
};

export function optionIcon(Icon: LucideIcon) {
  return <Icon aria-hidden="true" />;
}

export function stateIcon(state: string) {
  const key = state.toLowerCase();
  return optionIcon(Object.hasOwn(states, key) ? states[key] : CircleDashed);
}

export function actionIcon(action: string) {
  const verb = action.slice(action.lastIndexOf(".") + 1);
  return optionIcon(Object.hasOwn(actions, verb) ? actions[verb] : Zap);
}
