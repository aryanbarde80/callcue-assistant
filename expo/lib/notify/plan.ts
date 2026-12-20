import { dueAt, isActive, MINUTE, nextOccurrence } from "../reminders/logic";
import type { Reminder } from "../reminders/types";

export type CallKind = "callRing" | "callVoice" | "callQuiet";

export interface PlannedCall {
  id: string;
  kind: CallKind;
  title: string;
  body?: string;
  at: Date;
  data: { reminderId: string };
}

/** The phone keeps at most 64 pending notifications per app. */
const LIMIT = 48;
const NUDGES = 3;
const NUDGE_GAP = 2 * MINUTE;
const REPEATS_AHEAD = 3;

/**
 * Every alert the phone should hold for these reminders: the reminder itself, the extra nudges of one that keeps
 * reminding, and the next few dates of one that repeats. Entries whose time has passed stay in the list (the phone
 * skips them) so a snooze started from the notification is kept alive.
 */
export function planCalls(reminders: Reminder[], now: number): PlannedCall[] {
  const out: PlannedCall[] = [];
  for (const r of reminders) {
    if (!isActive(r) || r.sample) continue;
    const kind: CallKind = r.sound === "silent" ? "callQuiet" : r.sound === "voice" ? "callVoice" : "callRing";
    const title = `Time to call ${r.name}!`;
    const body = r.notes || undefined;
    const data = { reminderId: r.id };
    const due = dueAt(r);
    out.push({ id: r.id, kind, title, body, at: new Date(due), data });
    if (r.repeatUntilAck) {
      for (let i = 1; i <= NUDGES; i++) {
        out.push({ id: `${r.id}~${i}`, kind, title, body: body ?? "You haven't answered this reminder yet.", at: new Date(due + i * NUDGE_GAP), data });
      }
    }
    let next = r.at;
    for (let i = 1; r.recurrence.kind !== "none" && i <= REPEATS_AHEAD; i++) {
      next = nextOccurrence(r.recurrence, next, Math.max(next, now));
      out.push({ id: `${r.id}@${i}`, kind, title, body, at: new Date(next), data });
    }
  }
  const past = out.filter((p) => p.at.getTime() <= now);
  const ahead = out.filter((p) => p.at.getTime() > now).sort((a, b) => a.at.getTime() - b.at.getTime());
  return [...past.slice(-8), ...ahead.slice(0, LIMIT - 8)];
}
