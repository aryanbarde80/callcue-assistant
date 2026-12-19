import type { Recurrence, Reminder, Status } from "./types";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** A reminder is "due" for this long after its time, then it counts as missed. */
export const DUE_WINDOW = 30 * MINUTE;

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** When the reminder will next ask for attention. */
export function dueAt(r: Reminder): number {
  return r.status === "snoozed" && r.snoozedUntil ? r.snoozedUntil : r.at;
}

export function statusOf(r: Reminder, now: number): Status {
  if (r.status === "completed") return "completed";
  const due = dueAt(r);
  if (now > due + DUE_WINDOW) return "missed";
  if (now >= due) return "due";
  return r.status;
}

export function isActive(r: Reminder): boolean {
  return r.status !== "completed";
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function sameDay(a: number | Date, b: number | Date): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

/** Whole calendar days from `now` to `at` in the phone's own timezone. */
export function dayDiff(at: number | Date, now: number | Date): number {
  return Math.round((startOfDay(new Date(at)).getTime() - startOfDay(new Date(now)).getTime()) / DAY);
}

/** The next time a repeating reminder falls after `after`, keeping its local clock time. */
export function nextOccurrence(rec: Recurrence, from: number, after: number): number {
  if (rec.kind === "none") return from;
  const d = new Date(from);
  for (let i = 0; i < 1500 && d.getTime() <= after; i++) step(rec, d);
  return d.getTime();
}

function step(rec: Recurrence, d: Date) {
  if (rec.kind === "daily") d.setDate(d.getDate() + 1);
  else if (rec.kind === "weekdays") {
    do d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6);
  } else if (rec.kind === "weekly") d.setDate(d.getDate() + 7);
  else if (rec.kind === "monthly") d.setMonth(d.getMonth() + 1);
}

/** "10 AM", "10:30 AM". */
export function timeLabel(at: number | Date): string {
  const d = new Date(at);
  const h = d.getHours();
  const m = d.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/** "Today", "Tomorrow", "Yesterday", "Monday", "Mon 21 Dec". */
export function dayLabel(at: number | Date, now: number | Date): string {
  const diff = dayDiff(at, now);
  const d = new Date(at);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return WEEKDAY_NAMES[d.getDay()];
  const base = `${WEEKDAY_NAMES[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
  return d.getFullYear() === new Date(now).getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

export function whenLabel(at: number | Date, now: number | Date): string {
  return `${dayLabel(at, now)}, ${timeLabel(at)}`;
}

/** The way it is said aloud: "tomorrow at 10 AM", "on Monday at 3 PM". */
export function spokenWhen(at: number | Date, now: number | Date): string {
  const diff = dayDiff(at, now);
  const d = new Date(at);
  const time = timeLabel(at);
  if (diff === 0) return `today at ${time}`;
  if (diff === 1) return `tomorrow at ${time}`;
  if (diff > 1 && diff < 7) return `on ${WEEKDAY_NAMES[d.getDay()]} at ${time}`;
  return `on ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} at ${time}`;
}

export function recurrenceLabel(rec: Recurrence): string {
  switch (rec.kind) {
    case "none":
      return "Does not repeat";
    case "daily":
      return "Every day";
    case "weekdays":
      return "Every weekday";
    case "weekly":
      return `Every ${WEEKDAY_NAMES[rec.weekday]}`;
    case "monthly":
      return "Every month";
  }
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Digits a dialer accepts, keeping a leading plus. */
export function cleanPhone(raw: string | undefined): string {
  if (!raw) return "";
  const t = raw.trim();
  return (t.startsWith("+") ? "+" : "") + t.replace(/[^\d]/g, "");
}

export function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
