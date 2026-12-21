import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";

import { dueAt, MINUTE, nextOccurrence } from "./logic";
import { sampleReminders } from "./sample";
import type { Reminder, ReminderInput } from "./types";

const KEY = "callmate.reminders.v1";

type State = { reminders: Reminder[]; loaded: boolean };

let state: State = { reminders: [], loaded: false };
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;

function publish(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Reads what is saved on this phone; the first launch starts with a few examples. */
export function loadReminders(): Promise<void> {
  loading ??= (async () => {
    let reminders: Reminder[];
    try {
      const raw = await AsyncStorage.getItem(KEY);
      reminders = raw ? (JSON.parse(raw) as Reminder[]) : sampleReminders(Date.now());
      // Reminders saved before the voice and ringtone choice existed rang with a tone.
      reminders = reminders.map((r) => (r.sound === "voice" || r.sound === "silent" ? r : { ...r, sound: "ringtone" }));
      if (!raw) await AsyncStorage.setItem(KEY, JSON.stringify(reminders));
    } catch {
      reminders = [];
    }
    publish({ reminders, loaded: true });
  })();
  return loading;
}

/**
 * Shows the change at once, then writes it to the phone. The promise rejects, and the change is undone,
 * when the write fails, so nothing is ever reported as saved that was not.
 */
async function commit(next: Reminder[]): Promise<void> {
  await loadReminders();
  const before = state.reminders;
  publish({ reminders: next, loaded: true });
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch (e) {
    publish({ reminders: before, loaded: true });
    throw e;
  }
}

export function getReminders(): Reminder[] {
  return state.reminders;
}

export function getReminder(id: string): Reminder | undefined {
  return state.reminders.find((r) => r.id === id);
}

export function useReminders(): State {
  useEffect(() => {
    loadReminders();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export async function addReminder(input: ReminderInput): Promise<Reminder> {
  await loadReminders();
  const name = input.name.trim();
  const reminder: Reminder = {
    id: newId(),
    name,
    phone: input.phone?.trim() || undefined,
    title: input.title?.trim() || `Call ${name}`,
    at: input.at,
    priority: input.priority ?? "medium",
    notes: input.notes?.trim() ?? "",
    recurrence: input.recurrence ?? { kind: "none" },
    status: "upcoming",
    sound: input.sound ?? "ringtone",
    repeatUntilAck: input.repeatUntilAck ?? false,
    createdAt: Date.now(),
  };
  await commit([...state.reminders, reminder]);
  return reminder;
}

export async function updateReminder(id: string, patch: Partial<Omit<Reminder, "id">>): Promise<Reminder | undefined> {
  await loadReminders();
  let updated: Reminder | undefined;
  const next = state.reminders.map((r) => {
    if (r.id !== id) return r;
    updated = { ...r, ...patch };
    return updated;
  });
  if (!updated) return undefined;
  await commit(next);
  return updated;
}

/** Moves a reminder to a new time and makes it upcoming again. */
export function rescheduleReminder(id: string, at: number) {
  return updateReminder(id, { at, snoozedUntil: undefined, status: "upcoming", completedAt: undefined });
}

export async function removeReminder(id: string): Promise<Reminder | undefined> {
  await loadReminders();
  const removed = state.reminders.find((r) => r.id === id);
  if (!removed) return undefined;
  await commit(state.reminders.filter((r) => r.id !== id));
  return removed;
}

export async function restoreReminder(reminder: Reminder): Promise<void> {
  await loadReminders();
  if (state.reminders.some((r) => r.id === reminder.id)) return;
  await commit([...state.reminders, reminder]);
}

/** Marks the call as made. A repeating reminder keeps a record of this call and moves on to its next date. */
export async function completeReminder(id: string, now = Date.now()): Promise<Reminder | undefined> {
  await loadReminders();
  const r = state.reminders.find((x) => x.id === id);
  if (!r) return undefined;
  if (r.recurrence.kind === "none") {
    return updateReminder(id, { status: "completed", completedAt: now, snoozedUntil: undefined });
  }
  const record: Reminder = {
    ...r,
    id: newId(),
    at: dueAt(r),
    recurrence: { kind: "none" },
    status: "completed",
    completedAt: now,
    snoozedUntil: undefined,
  };
  const moved: Reminder = { ...r, at: nextOccurrence(r.recurrence, r.at, now), status: "upcoming", snoozedUntil: undefined };
  await commit([...state.reminders.map((x) => (x.id === id ? moved : x)), record]);
  return moved;
}

export function reopenReminder(id: string) {
  return updateReminder(id, { status: "upcoming", completedAt: undefined });
}

export function snoozeReminder(id: string, minutes: number, now = Date.now()) {
  return updateReminder(id, { status: "snoozed", snoozedUntil: now + minutes * MINUTE, completedAt: undefined });
}

export async function clearSamples(): Promise<void> {
  await loadReminders();
  await commit(state.reminders.filter((r) => !r.sample));
}

export function hasSamples(): boolean {
  return state.reminders.some((r) => r.sample);
}

/** Replaces any examples with a fresh example week. The person's own reminders are left alone. */
export async function addSamples(now = Date.now()): Promise<void> {
  await loadReminders();
  await commit([...state.reminders.filter((r) => !r.sample), ...sampleReminders(now)]);
}
