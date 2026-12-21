import { beforeEach, describe, expect, test } from "bun:test";

import type { Reminder, ReminderInput } from "../reminders/types";
import { type ContactMatch, type Ctx, type Deps, respond } from "./assistant";
import { parseCommand } from "./parse";

// Saturday 19 December 2026, 4:04 PM, local time.
const NOW = new Date(2026, 11, 19, 16, 4);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();

let list: Reminder[];
let contacts: ContactMatch[];
let canNotify: boolean;
let failSave: boolean;

const deps: Deps = {
  now: () => NOW,
  list: () => list,
  add: async (input: ReminderInput) => {
    if (failSave) throw new Error("disk full");
    const r: Reminder = {
      id: `r${list.length + 1}`, name: input.name, phone: input.phone, title: input.title ?? `Call ${input.name}`, at: input.at,
      priority: input.priority ?? "medium", notes: input.notes ?? "", recurrence: input.recurrence ?? { kind: "none" },
      status: "upcoming", sound: "ringtone", repeatUntilAck: false, createdAt: NOW.getTime(),
    };
    list = [...list, r];
    return r;
  },
  reschedule: async (id, when) => { list = list.map((r) => (r.id === id ? { ...r, at: when, status: "upcoming", snoozedUntil: undefined } : r)); },
  update: async (id, patch) => { list = list.map((r) => (r.id === id ? { ...r, ...patch } : r)); },
  remove: async (id) => { list = list.filter((r) => r.id !== id); },
  complete: async (id) => { list = list.map((r) => (r.id === id ? { ...r, status: "completed" } : r)); },
  snooze: async (id, minutes) => { list = list.map((r) => (r.id === id ? { ...r, status: "snoozed", snoozedUntil: NOW.getTime() + minutes * 60_000 } : r)); },
  findContacts: async (name) => contacts.filter((c) => c.name.toLowerCase().startsWith(name.toLowerCase())),
  confirmAlert: async () => canNotify,
};

beforeEach(() => { list = []; contacts = []; canNotify = true; failSave = false; });

async function say(text: string, ctx: Ctx = {}) {
  return respond(text, ctx, deps);
}

describe("the user's example commands", () => {
  test("Remind me to call Rahul tomorrow at 10 AM", async () => {
    const r = await say("Remind me to call Rahul tomorrow at 10 AM.");
    expect(r.text).toBe("Sure! I'll remind you to call Rahul tomorrow at 10 AM.");
    expect(list[0].name).toBe("Rahul");
    expect(list[0].at).toBe(at(20, 10));
  });

  test("a bare hour, then 'Actually, make it 11'", async () => {
    const first = await say("Remind me to call Rahul tomorrow at 10.");
    expect(first.text).toBe("Sure! I'll remind you to call Rahul tomorrow at 10 AM.");
    const second = await say("Actually, make it 11.", first.ctx);
    expect(second.text).toBe("Done! I've updated your reminder to 11 AM.");
    expect(list).toHaveLength(1);
    expect(list[0].at).toBe(at(20, 11));
  });

  test("in two hours", async () => {
    await say("Remind me to call my manager in two hours.");
    expect(list[0].name).toBe("Manager");
    expect(list[0].at).toBe(at(19, 18, 4));
  });

  test("the HR team on Monday at 3 PM", async () => {
    await say("Remind me to call the HR team on Monday at 3 PM.");
    expect(list[0].name).toBe("HR Team");
    expect(list[0].at).toBe(at(21, 15));
  });

  test("forgot yesterday, remind today at 8 PM", async () => {
    await say("I forgot to call Neha yesterday. Remind me today at 8 PM.");
    expect(list[0].name).toBe("Neha");
    expect(list[0].at).toBe(at(19, 20));
  });

  test("follow up after three days", async () => {
    await say("Remind me to follow up with the recruiter after three days.");
    expect(list[0].title).toBe("Follow up with Recruiter");
    expect(list[0].at).toBe(at(22, 16, 4));
  });

  test("every Friday asks for the time, then repeats weekly", async () => {
    const q = await say("Every Friday, remind me to call Dad.");
    expect(q.asking).toBe(true);
    expect(list).toHaveLength(0);
    const done = await say("7:30 pm", q.ctx);
    expect(list[0].recurrence).toEqual({ kind: "weekly", weekday: 5 });
    expect(list[0].at).toBe(at(25, 19, 30));
    expect(done.text).toContain("every Friday at 7:30 PM");
  });

  test("tomorrow evening is asked about, not guessed", async () => {
    const q = await say("Call Amit regarding the project tomorrow evening.");
    expect(q.text).toBe("What time tomorrow evening?");
    expect(list).toHaveLength(0);
    await say("7", q.ctx);
    expect(list[0].at).toBe(at(20, 19));
    expect(list[0].notes).toBe("The project");
  });

  test("after reaching home needs a time", async () => {
    const q = await say("I need to call Mom after reaching home.");
    expect(q.asking).toBe(true);
    expect(list).toHaveLength(0);
    await say("9 pm", q.ctx);
    expect(list[0].name).toBe("Mom");
    expect(list[0].at).toBe(at(19, 21));
  });
});

describe("contextual commands", () => {
  beforeEach(async () => {
    await say("Remind me to call Rahul on Tuesday at 10 AM");
    await say("Remind me to call Amit tomorrow at 5 pm");
  });

  test("Move my Rahul reminder to tomorrow keeps the time", async () => {
    await say("Move my Rahul reminder to tomorrow.");
    expect(list.find((r) => r.name === "Rahul")?.at).toBe(at(20, 10));
  });

  test("Cancel my reminder to call Amit", async () => {
    const r = await say("Cancel my reminder to call Amit.");
    expect(r.text).toBe("Cancelled your reminder to call Amit.");
    expect(list.map((x) => x.name)).toEqual(["Rahul"]);
  });

  test("What calls do I have today? / Which calls did I miss?", async () => {
    expect((await say("What calls do I have today?")).text).toBe("No calls scheduled for today.");
    list = [...list, { ...list[0], id: "old", name: "Sunita", at: at(18, 9) }];
    expect((await say("Which calls did I miss?")).text).toContain("You missed 1 call: Sunita");
  });

  test("Remind me again after 15 minutes", async () => {
    const ctx = { lastId: list[1].id };
    const r = await say("Remind me again after 15 minutes.", ctx);
    expect(r.text).toContain("again in 15 minutes");
    expect(list[1].snoozedUntil).toBe(NOW.getTime() + 15 * 60_000);
  });

  test("Create the same reminder every Monday", async () => {
    const r = await say("Create the same reminder every Monday.", { lastId: list[0].id });
    expect(list[0].recurrence).toEqual({ kind: "weekly", weekday: 1 });
    expect(list[0].at).toBe(at(21, 10));
    expect(r.text).toContain("every Monday at 10 AM");
  });
});

describe("edge cases", () => {
  test("no date or time is asked for", async () => {
    const q = await say("Remind me to call Dad");
    expect(q.text).toBe("When should I remind you to call Dad?");
    expect(list).toHaveLength(0);
  });

  test("a time that already passed today is not saved", async () => {
    const q = await say("Remind me to call Dad today at 9 am");
    expect(q.asking).toBe(true);
    expect(list).toHaveLength(0);
  });

  test("the same reminder is not saved twice", async () => {
    await say("Remind me to call Rahul tomorrow at 10 AM");
    const r = await say("Remind me to call Rahul tomorrow at 10 AM");
    expect(r.text).toContain("You already have a reminder");
    expect(list).toHaveLength(1);
  });

  test("two contacts with the same name: the person chooses", async () => {
    contacts = [{ name: "Rahul Verma", phone: "111" }, { name: "Rahul Shah", phone: "222" }];
    const q = await say("Remind me to call Rahul tomorrow at 10 AM");
    expect(q.text).toBe("I found 2 contacts named Rahul. Which one?");
    expect(list).toHaveLength(0);
    await say("Rahul Shah 222", q.ctx);
    expect(list[0].phone).toBe("222");
  });

  test("a failed save is never reported as saved", async () => {
    failSave = true;
    const r = await say("Remind me to call Rahul tomorrow at 10 AM");
    expect(r.text).toContain("couldn't save");
  });

  test("notifications off is said out loud", async () => {
    canNotify = false;
    const r = await say("Remind me to call Rahul tomorrow at 10 AM");
    expect(r.text).toContain("allow notifications for CallMate");
  });

  test("several reminders in one sentence", async () => {
    await say("Remind me to call Rahul tomorrow at 10 AM and remind me to call Dad at 6 pm");
    expect(list.map((r) => r.name)).toEqual(["Rahul", "Dad"]);
    expect(list[1].at).toBe(at(19, 18));
  });

  test("urgent sets high priority", () => {
    expect(parseCommand("Remind me to call Rahul tomorrow at 10, it's urgent").priority).toBe("high");
  });
});
