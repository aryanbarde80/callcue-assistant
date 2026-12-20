export type Priority = "low" | "medium" | "high";

export type Recurrence =
  | { kind: "none" }
  | { kind: "daily" }
  | { kind: "weekdays" }
  | { kind: "weekly"; weekday: number }
  | { kind: "monthly" };

/** What is stored. "Missed" and "due" are worked out from the clock, so a restart or a timezone change cannot lose them. */
export type StoredStatus = "upcoming" | "snoozed" | "completed";
export type Status = StoredStatus | "due" | "missed";

/** Voice: a spoken alert. Ringtone: a ringing tone. Silent: the alert shows without a sound. */
export type AlertSound = "voice" | "ringtone" | "silent";

export interface Reminder {
  id: string;
  /** Who to call. */
  name: string;
  phone?: string;
  title: string;
  /** The scheduled moment, as an absolute instant (ms since epoch). */
  at: number;
  /** Set while snoozed: the moment the reminder comes back. */
  snoozedUntil?: number;
  priority: Priority;
  notes: string;
  recurrence: Recurrence;
  status: StoredStatus;
  sound: AlertSound;
  /** Nudge again a few times until the person answers the reminder. */
  repeatUntilAck: boolean;
  createdAt: number;
  completedAt?: number;
  /** Example data shown at first launch; never scheduled as a real notification. */
  sample?: boolean;
}

export type ReminderInput = Pick<Reminder, "name" | "at"> &
  Partial<Pick<Reminder, "phone" | "title" | "priority" | "notes" | "recurrence" | "sound" | "repeatUntilAck">>;
