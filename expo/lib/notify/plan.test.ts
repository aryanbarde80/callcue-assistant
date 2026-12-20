import { expect, test } from "bun:test";

import type { Reminder } from "../reminders/types";
import { planCalls } from "./plan";

const NOW = new Date(2026, 11, 19, 16, 4).getTime();
const base: Reminder = {
  id: "a", name: "Rahul", title: "Call Rahul", at: new Date(2026, 11, 20, 10).getTime(), priority: "medium", notes: "Design review",
  recurrence: { kind: "none" }, status: "upcoming", sound: "ringtone", repeatUntilAck: false, createdAt: NOW,
};

test("a reminder becomes one alert titled 'Time to call Rahul!'", () => {
  const plan = planCalls([base], NOW);
  expect(plan).toHaveLength(1);
  expect(plan[0].title).toBe("Time to call Rahul!");
  expect(plan[0].at.getTime()).toBe(base.at);
});

test("completed and example reminders are never scheduled", () => {
  expect(planCalls([{ ...base, status: "completed" }, { ...base, id: "b", sample: true }], NOW)).toHaveLength(0);
});

test("keep reminding adds three nudges two minutes apart", () => {
  const plan = planCalls([{ ...base, repeatUntilAck: true }], NOW);
  expect(plan.map((p) => p.at.getTime() - base.at)).toEqual([0, 120_000, 240_000, 360_000]);
});

test("a snoozed reminder alerts at the snoozed time, and a silent one uses the quiet kind", () => {
  const until = NOW + 10 * 60_000;
  const plan = planCalls([{ ...base, status: "snoozed", snoozedUntil: until, sound: "silent" }], NOW);
  expect(plan[0].at.getTime()).toBe(until);
  expect(plan[0].kind).toBe("callQuiet");
});

test("a weekly reminder also holds its next three dates", () => {
  const plan = planCalls([{ ...base, recurrence: { kind: "weekly", weekday: 0 } }], NOW);
  expect(plan.map((p) => new Date(p.at).getDate())).toEqual([20, 27, 3, 10]);
});

test("a voice reminder uses the spoken alert and a ringtone reminder the ringing one", () => {
  expect(planCalls([{ ...base, sound: "voice" }], NOW)[0].kind).toBe("callVoice");
  expect(planCalls([{ ...base, sound: "ringtone" }], NOW)[0].kind).toBe("callRing");
});
