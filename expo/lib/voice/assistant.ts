/**
 * The conversation: takes what was said, changes reminders through `deps`, and answers. It never says a reminder
 * was saved before the save has finished.
 */
import {
  dueAt,
  isActive,
  nextOccurrence,
  recurrenceLabel,
  sameDay,
  sameName,
  spokenWhen,
  statusOf,
  timeLabel,
  WEEKDAY_NAMES,
} from "../reminders/logic";
import type { Priority, Recurrence, Reminder, ReminderInput } from "../reminders/types";
import {
  type AskKind,
  cleanName,
  type Command,
  hasWhen,
  mergeWhen,
  normalize,
  parseCommand,
  parseWhen,
  resolveDay,
  resolveWhen,
  splitCommands,
  type WhenSpec,
} from "./parse";

export interface ContactMatch {
  name: string;
  phone: string;
  label?: string;
}

interface Draft {
  name?: string;
  verb: string;
  purpose?: string;
  when: WhenSpec;
  recurrence?: Command["recurrence"];
  priority?: Priority;
  phone?: string;
  contactChecked?: boolean;
}

type Pending =
  | { kind: "draft"; draft: Draft; need: "name" | "when" | "contact"; options?: ContactMatch[] }
  | { kind: "update"; id: string; when: WhenSpec };

export interface Ctx {
  /** The reminder the conversation is about, so "make it 11" knows what "it" is. */
  lastId?: string;
  pending?: Pending;
}

export interface Reply {
  text: string;
  /** Likely answers, offered as taps. */
  chips?: string[];
  ctx: Ctx;
  /** The assistant asked something and is waiting for the answer. */
  asking?: boolean;
}

export interface Deps {
  now(): Date;
  list(): Reminder[];
  add(input: ReminderInput): Promise<Reminder>;
  reschedule(id: string, at: number): Promise<unknown>;
  update(id: string, patch: Partial<Reminder>): Promise<unknown>;
  remove(id: string): Promise<unknown>;
  complete(id: string): Promise<unknown>;
  snooze(id: string, minutes: number): Promise<unknown>;
  findContacts(name: string): Promise<ContactMatch[]>;
  /** Whether the phone now holds an alert for this reminder. */
  confirmAlert(id: string): Promise<boolean>;
  /** Another way to read a sentence, such as a cloud model. Returning null falls back to the phone's own reading. */
  interpret?(text: string): Promise<Command | null>;
}

const SAVE_FAILED = "I couldn't save that on this phone, so nothing was changed. Please try again.";

function dayWords(spec: WhenSpec, now: Date): string {
  if (!spec.day) return "";
  const d = resolveDay(spec.day, now);
  const diff = Math.round((d.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  if (diff === 0) return spec.part === "night" ? "tonight" : spec.part ? `this ${spec.part}` : "today";
  const part = spec.part ? ` ${spec.part}` : "";
  if (diff === 1) return `tomorrow${part}`;
  if (diff < 7) return `on ${WEEKDAY_NAMES[d.getDay()]}${part}`;
  return `on ${spokenWhen(d, now).split(" at ")[0].replace(/^on /, "")}${part}`;
}

function question(ask: AskKind, draft: { name?: string; when: WhenSpec }, now: Date): { text: string; chips: string[] } {
  const who = draft.name ? ` to call ${draft.name}` : "";
  const day = dayWords(draft.when, now);
  switch (ask) {
    case "event":
      return {
        text: `I can't tell when you've ${draft.when.event ?? "done that"}, so I need a time. When should I remind you${who}?`,
        chips: ["In 1 hour", "Today at 8 PM", "Tomorrow at 9 AM"],
      };
    case "past":
      return { text: "That time has already passed. When should I remind you instead?", chips: ["In 1 hour", "Today at 8 PM", "Tomorrow at 9 AM"] };
    case "partTime": {
      const chips =
        draft.when.part === "morning"
          ? ["8 AM", "9 AM", "10 AM"]
          : draft.when.part === "afternoon"
            ? ["1 PM", "3 PM", "4 PM"]
            : draft.when.part === "evening"
              ? ["6 PM", "7 PM", "8 PM"]
              : ["9 PM", "10 PM"];
      return { text: `What time ${day || `in the ${draft.when.part}`}?`, chips };
    }
    case "time":
      return { text: `What time ${day}?`.replace(" ?", "?"), chips: ["9 AM", "12 PM", "6 PM"] };
    default:
      return { text: `When should I remind you${who}?`, chips: ["In 1 hour", "Today at 6 PM", "Tomorrow at 10 AM"] };
  }
}

function describe(r: Reminder): string {
  return r.title.replace(/^Call /, "call ").replace(/^Follow up with /, "follow up with ").replace(/^Check in with /, "check in with ");
}

function findByName(list: Reminder[], name: string, now: number): Reminder | undefined {
  const lower = name.toLowerCase();
  return list
    .filter(isActive)
    .filter((r) => sameName(r.name, name) || r.name.toLowerCase().split(/\s+/).includes(lower) || r.name.toLowerCase().startsWith(lower))
    .sort((a, b) => Math.abs(dueAt(a) - now) - Math.abs(dueAt(b) - now))[0];
}

function target(cmd: Command, ctx: Ctx, deps: Deps): { r?: Reminder; missing?: string } {
  const list = deps.list();
  if (cmd.name) {
    const r = findByName(list, cmd.name, deps.now().getTime());
    return r ? { r } : { missing: `I couldn't find a reminder for ${cmd.name}.` };
  }
  const last = ctx.lastId ? list.find((r) => r.id === ctx.lastId && isActive(r)) : undefined;
  if (last) return { r: last };
  return { missing: "Which reminder do you mean? Tell me who the call is with." };
}

function finalRecurrence(rec: Command["recurrence"], at: Date): Recurrence | undefined {
  if (!rec) return undefined;
  if (rec.kind === "weekly") return { kind: "weekly", weekday: at.getDay() };
  return rec;
}

function recurrenceWords(rec: Recurrence, at: Date): string {
  const time = timeLabel(at);
  if (rec.kind === "weekly") return `every ${WEEKDAY_NAMES[rec.weekday]} at ${time}`;
  if (rec.kind === "daily") return `every day at ${time}`;
  if (rec.kind === "weekdays") return `every weekday at ${time}`;
  return `every month at ${time}`;
}

async function advance(draft: Draft, ctx: Ctx, deps: Deps): Promise<Reply> {
  const now = deps.now();
  if (!draft.name) {
    return { text: "Who should I remind you to call?", ctx: { ...ctx, pending: { kind: "draft", draft, need: "name" } }, asking: true };
  }
  const who = draft.name;
  const resolved = resolveWhen(draft.when, now);
  if (!resolved.ok) {
    const q = question(resolved.ask, draft, now);
    const next: Draft = { ...draft };
    if (resolved.ask === "event" && draft.when.event) {
      const note = `After ${draft.when.event}`;
      next.purpose = draft.purpose ? `${draft.purpose} (${note.toLowerCase()})` : note;
      next.when = { ...draft.when, event: undefined };
    }
    if (resolved.ask === "past") next.when = { ...draft.when, past: undefined, day: undefined, time: undefined };
    return { ...q, ctx: { ...ctx, pending: { kind: "draft", draft: next, need: "when" } }, asking: true };
  }
  const at = resolved.at;

  if (!draft.contactChecked) {
    const matches = await deps.findContacts(draft.name).catch(() => []);
    draft = { ...draft, contactChecked: true };
    if (matches.length === 1) draft.phone = matches[0].phone;
    else if (matches.length > 1) {
      const options = matches.slice(0, 4);
      return {
        text: `I found ${matches.length} contacts named ${draft.name}. Which one?`,
        chips: [...options.map((m) => (m.label ? `${m.name} (${m.label})` : `${m.name} ${m.phone}`)), "None of these"],
        ctx: { ...ctx, pending: { kind: "draft", draft, need: "contact", options } },
        asking: true,
      };
    }
  }

  const duplicate = deps.list().find((r) => isActive(r) && sameName(r.name, draft.name ?? "") && Math.abs(dueAt(r) - at.getTime()) < 60_000);
  if (duplicate) {
    return { text: `You already have a reminder to ${describe(duplicate)} ${spokenWhen(at, now)}.`, ctx: { lastId: duplicate.id } };
  }

  const recurrence = finalRecurrence(draft.recurrence, at);
  let saved: Reminder;
  try {
    saved = await deps.add({
      name: who,
      phone: draft.phone,
      title: `${draft.verb} ${who}`,
      at: at.getTime(),
      notes: draft.purpose ?? "",
      priority: draft.priority,
      recurrence,
    });
  } catch {
    return { text: SAVE_FAILED, ctx: { ...ctx, pending: undefined } };
  }
  const when = recurrence ? `${recurrenceWords(recurrence, at)}, starting ${spokenWhen(at, now).split(" at ")[0]}` : spokenWhen(at, now);
  const alerting = await deps.confirmAlert(saved.id).catch(() => false);
  const alert = alerting ? "" : " It's saved, but notifications are off, so you won't get the alert until you turn them on.";
  return { text: `Sure! I'll remind you to ${describe(saved)} ${when}.${alert}`, ctx: { lastId: saved.id } };
}

async function fillDraft(text: string, cmd: Command, pending: Extract<Pending, { kind: "draft" }>, ctx: Ctx, deps: Deps): Promise<Reply> {
  const draft = { ...pending.draft };
  if (pending.need === "name") {
    const name = cmd.name ?? cleanName(text.replace(/^(?:it's|its|with|call)\s+/i, ""));
    if (!name) return { text: "Sorry, who is the call with?", ctx, asking: true };
    draft.name = name;
    if (hasWhen(cmd.when)) draft.when = mergeWhen(draft.when, cmd.when);
    return advance(draft, ctx, deps);
  }
  if (pending.need === "contact") {
    const options = pending.options ?? [];
    const t = text.toLowerCase();
    const ordinal = ["first", "second", "third", "fourth"].findIndex((w) => t.includes(w));
    const pick =
      options.find((o) => t.includes(o.phone.toLowerCase()) || (o.label && t.includes(o.label.toLowerCase()) && t.includes(o.name.toLowerCase()))) ??
      options.find((o) => t === o.name.toLowerCase()) ??
      (ordinal >= 0 ? options[ordinal] : undefined);
    if (pick) draft.phone = pick.phone;
    else if (!/\bnone\b|\bskip\b|\bno\b|\bneither\b/.test(t)) {
      return { text: "Which one should I use? You can also say none of these.", chips: undefined, ctx, asking: true };
    }
    return advance(draft, ctx, deps);
  }
  const when = spokenWhenSpec(text, cmd);
  if (!hasWhen(when)) return { text: "Sorry, I didn't get a time from that. When should I remind you?", ctx, asking: true };
  draft.when = mergeWhen(draft.when, when);
  if (cmd.recurrence) draft.recurrence = cmd.recurrence;
  return advance(draft, ctx, deps);
}

async function applyUpdate(r: Reminder, when: WhenSpec, cmd: Command, ctx: Ctx, deps: Deps): Promise<Reply> {
  const now = deps.now();
  const base = new Date(dueAt(r));
  if (!hasWhen(when) && cmd.priority) {
    try {
      await deps.update(r.id, { priority: cmd.priority });
    } catch {
      return { text: SAVE_FAILED, ctx };
    }
    return { text: `Done! Your reminder to ${describe(r)} is now ${cmd.priority} priority.`, ctx: { lastId: r.id } };
  }
  const resolved = resolveWhen(when, now, base);
  if (!resolved.ok) {
    const q = question(resolved.ask === "when" ? "when" : resolved.ask, { when }, now);
    const text = resolved.ask === "when" ? `When should I move your reminder to ${describe(r)} to?` : q.text;
    return { text, chips: q.chips, ctx: { lastId: r.id, pending: { kind: "update", id: r.id, when } }, asking: true };
  }
  const at = resolved.at;
  try {
    await deps.reschedule(r.id, at.getTime());
    if (cmd.priority) await deps.update(r.id, { priority: cmd.priority });
  } catch {
    return { text: SAVE_FAILED, ctx: { lastId: r.id } };
  }
  const to = sameDay(at, base) ? timeLabel(at) : spokenWhen(at, now);
  return { text: `Done! I've updated your reminder to ${to}.`, ctx: { lastId: r.id } };
}

function listWords(items: Reminder[], now: Date, withDay: boolean): string {
  return items
    .slice(0, 5)
    .map((r) => `${r.name} ${withDay ? spokenWhen(dueAt(r), now) : `at ${timeLabel(dueAt(r))}`}`)
    .join(", ");
}

function answerQuery(cmd: Command, ctx: Ctx, deps: Deps): Reply {
  const now = deps.now();
  const t = now.getTime();
  const all = deps.list();
  const active = all.filter(isActive).sort((a, b) => dueAt(a) - dueAt(b));
  const count = (n: number) => `${n} call${n === 1 ? "" : "s"}`;
  if (cmd.query === "missed") {
    const missed = active.filter((r) => statusOf(r, t) === "missed");
    return { text: missed.length ? `You missed ${count(missed.length)}: ${listWords(missed, now, true)}.` : "You haven't missed any calls.", ctx };
  }
  if (cmd.query === "completed") {
    const done = all.filter((r) => r.status === "completed" && sameDay(r.completedAt ?? 0, t));
    return { text: done.length ? `You've made ${count(done.length)} today: ${done.map((r) => r.name).join(", ")}.` : "No calls marked as done today yet.", ctx };
  }
  if (cmd.query === "today" || cmd.query === "tomorrow") {
    const day = cmd.query === "today" ? t : t + 86_400_000;
    const items = active.filter((r) => sameDay(dueAt(r), day) && statusOf(r, t) !== "missed");
    return {
      text: items.length ? `You have ${count(items.length)} ${cmd.query}: ${listWords(items, now, false)}.` : `No calls scheduled for ${cmd.query}.`,
      ctx,
    };
  }
  const next = active.filter((r) => dueAt(r) >= t);
  return { text: next.length ? `Coming up: ${listWords(next, now, true)}.` : "You have no upcoming calls.", ctx };
}

/** The time words of an answer: a cloud reading when there is one, otherwise the phone's own loose reading. */
function spokenWhenSpec(text: string, cmd: Command): WhenSpec {
  return cmd.cloud && hasWhen(cmd.when) ? cmd.when : parseWhen(normalize(text), true);
}

async function handle(text: string, ctx: Ctx, deps: Deps): Promise<Reply> {
  const cmd = (await deps.interpret?.(text).catch(() => null)) ?? parseCommand(text);
  const now = deps.now();
  const pending = ctx.pending;

  if (pending) {
    const newTopic = (cmd.intent === "create" && pending.kind === "draft" && pending.need !== "name") || cmd.intent === "query";
    if (cmd.intent === "no" || (cmd.intent === "cancel" && !cmd.name)) {
      if (pending.kind === "draft" && pending.need === "contact") return fillDraft("none", cmd, pending, ctx, deps);
      return { text: "Okay, I've dropped that.", ctx: { lastId: ctx.lastId } };
    }
    if (!newTopic) {
      if (pending.kind === "draft") return fillDraft(text, cmd, pending, ctx, deps);
      const r = deps.list().find((x) => x.id === pending.id);
      const when = spokenWhenSpec(text, cmd);
      if (r && hasWhen(when)) return applyUpdate(r, mergeWhen(pending.when, when), cmd, { lastId: r.id }, deps);
      return { text: "Sorry, I didn't get a time from that. When should I move it to?", ctx, asking: true };
    }
    ctx = { lastId: ctx.lastId };
  }

  switch (cmd.intent) {
    case "create":
      return advance({ name: cmd.name, verb: cmd.verb, purpose: cmd.purpose, when: cmd.when, recurrence: cmd.recurrence, priority: cmd.priority }, ctx, deps);
    case "query":
      return answerQuery(cmd, ctx, deps);
    case "update": {
      const { r, missing } = target(cmd, ctx, deps);
      if (!r) return { text: missing ?? "", ctx };
      return applyUpdate(r, cmd.when, cmd, ctx, deps);
    }
    case "no":
    case "cancel": {
      if (cmd.intent === "no" && !/cancel/i.test(text)) return { text: "Okay.", ctx };
      const { r, missing } = target(cmd, ctx, deps);
      if (!r) return { text: missing ?? "", ctx };
      try {
        await deps.remove(r.id);
      } catch {
        return { text: SAVE_FAILED, ctx };
      }
      return { text: `Cancelled your reminder to ${describe(r)}.`, ctx: {} };
    }
    case "snooze": {
      const list = deps.list().filter(isActive);
      const named = cmd.name ? findByName(list, cmd.name, now.getTime()) : undefined;
      const last = ctx.lastId ? list.find((r) => r.id === ctx.lastId) : undefined;
      const due = list.filter((r) => dueAt(r) <= now.getTime()).sort((a, b) => dueAt(b) - dueAt(a))[0];
      const r = named ?? last ?? due;
      if (!r) return { text: "There's no reminder to snooze right now.", ctx };
      const minutes = cmd.when.offsetMs != null ? Math.max(1, Math.round(cmd.when.offsetMs / 60_000)) : 10;
      try {
        await deps.snooze(r.id, minutes);
      } catch {
        return { text: SAVE_FAILED, ctx };
      }
      const span = minutes % 60 === 0 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : `${minutes} minutes`;
      return { text: `Okay, I'll remind you to ${describe(r)} again in ${span}.`, ctx: { lastId: r.id } };
    }
    case "repeat": {
      const { r, missing } = target(cmd, ctx, deps);
      if (!r) return { text: missing ?? "", ctx };
      const rec = cmd.recurrence;
      if (!rec) return { text: "How often should it repeat? For example, every Monday.", ctx, asking: true };
      const resolved = resolveWhen(cmd.when, now, new Date(dueAt(r)));
      let at = resolved.ok ? resolved.at : new Date(dueAt(r));
      const recurrence = finalRecurrence(rec, at) as Recurrence;
      if (at.getTime() <= now.getTime()) at = new Date(nextOccurrence(recurrence, at.getTime(), now.getTime()));
      try {
        await deps.update(r.id, { recurrence, at: at.getTime(), status: "upcoming", snoozedUntil: undefined });
      } catch {
        return { text: SAVE_FAILED, ctx };
      }
      return { text: `Done! I'll remind you to ${describe(r)} ${recurrenceWords(recurrence, at)}.`, ctx: { lastId: r.id } };
    }
    case "complete": {
      const { r, missing } = target(cmd, ctx, deps);
      if (!r) return { text: missing ?? "", ctx };
      try {
        await deps.complete(r.id);
      } catch {
        return { text: SAVE_FAILED, ctx };
      }
      return { text: `Nice. I've marked your call with ${r.name} as done.`, ctx: {} };
    }
    case "yes":
      return { text: "Got it.", ctx };
    default:
      if (hasWhen(cmd.when)) {
        return advance({ verb: "Call", when: cmd.when, recurrence: cmd.recurrence, priority: cmd.priority }, ctx, deps);
      }
      return { text: "I didn't catch that. Try “Remind me to call Rahul tomorrow at 10 AM.”", ctx };
  }
}

/** Answers one thing the person said; a sentence holding several reminders is handled one after another. */
export async function respond(text: string, ctx: Ctx, deps: Deps): Promise<Reply> {
  const parts = ctx.pending ? [text] : splitCommands(text);
  let current = ctx;
  const said: string[] = [];
  let last: Reply = { text: "", ctx };
  for (const part of parts.length ? parts : [text]) {
    last = await handle(part, current, deps);
    current = last.ctx;
    said.push(last.text);
    if (last.asking) break;
  }
  return { ...last, text: said.join(" ") };
}

export { recurrenceLabel };
