import { DAY, HOUR, MINUTE } from "./logic";
import type { Priority, Recurrence, Reminder } from "./types";

function at(now: number, dayOffset: number, hour: number, minute = 0): number {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

/** A believable week of calls, some made and some missed, so no screen opens empty. */
export function sampleReminders(now: number): Reminder[] {
  let n = 0;
  const make = (
    name: string,
    when: number,
    notes: string,
    priority: Priority,
    extra: Partial<Reminder> = {},
  ): Reminder => ({
    id: `sample-${n++}`,
    name,
    title: `Call ${name}`,
    at: when,
    priority,
    notes,
    recurrence: { kind: "none" } as Recurrence,
    status: "upcoming",
    sound: "default",
    repeatUntilAck: false,
    createdAt: now - 3 * DAY,
    sample: true,
    ...extra,
  });
  const done = (name: string, when: number, notes: string, priority: Priority = "medium") =>
    make(name, when, notes, priority, { status: "completed", completedAt: when + 12 * MINUTE });

  // Later today, always ahead of the clock so today is never empty.
  const soon = now + 50 * MINUTE - (now % (5 * MINUTE));
  const later = Math.min(soon + 3 * HOUR, at(now, 0, 23, 30));
  const friday = new Date(now).getDay();
  const toFriday = ((5 - friday + 7) % 7) || 7;

  return [
    make("Rahul Verma", soon, "Confirm Thursday's design review", "high", { phone: "+91 98200 14471" }),
    make("Mom", Math.max(later, soon + 30 * MINUTE), "Ask about the weekend plan", "medium", { phone: "+91 98111 20834" }),
    make("Neha Kapoor", at(now, 1, 10), "Follow up on the contract draft", "high", { phone: "+91 99304 55120" }),
    make("HR team", at(now, 2, 15), "Leave balance for January", "low"),
    make("Dad", at(now, toFriday, 19, 30), "Weekly catch-up", "medium", {
      recurrence: { kind: "weekly", weekday: 5 },
      phone: "+91 98111 20835",
    }),
    make("Amit Shah", at(now, -1, 17), "Project budget numbers", "high", { phone: "+91 97690 31188" }),
    done("Priya Nair", at(now, -1, 11), "Apartment viewing time"),
    done("Dr. Mehta's clinic", at(now, -2, 9, 30), "Reschedule the check-up"),
    done("Karan (recruiter)", at(now, -3, 16), "Notice period question", "high"),
    make("Sunita Rao", at(now, -4, 14), "Return her call about the invoice", "medium"),
    done("Dad", at(now, -toFridayBack(now), 19, 30), "Weekly catch-up"),
    done("Bank relationship manager", at(now, -6, 12), "Card limit request", "low"),
  ];
}

function toFridayBack(now: number): number {
  const day = new Date(now).getDay();
  return ((day - 5 + 7) % 7) || 7;
}
