/**
 * Turns a spoken or typed sentence into a structured command. Pure: it never reads the clock or storage,
 * so the same sentence and the same `now` always give the same answer.
 */
import { HOUR, MINUTE, startOfDay } from "../reminders/logic";
import type { Priority, Recurrence } from "../reminders/types";

export type Meridiem = "am" | "pm";
export type DayPart = "morning" | "afternoon" | "evening" | "night";

export type DaySpec =
  | { kind: "offset"; days: number }
  | { kind: "weekday"; weekday: number }
  | { kind: "date"; month: number; day: number };

export interface WhenSpec {
  day?: DaySpec;
  time?: { hour: number; minute: number; meridiem?: Meridiem };
  /** Said without a time, as in "pm" or "in the morning". */
  meridiem?: Meridiem;
  part?: DayPart;
  /** "in 2 hours", "after 15 minutes". */
  offsetMs?: number;
  /** "push it by 30 minutes": counted from the reminder's own time. */
  offsetFromBase?: boolean;
  /** "in 3 days": the same clock time as now. */
  keepClock?: boolean;
  /** Only a day that is already over was named. */
  past?: boolean;
  /** "after reaching home": something the phone cannot observe. */
  event?: string;
}

export type Intent =
  | "create"
  | "update"
  | "cancel"
  | "snooze"
  | "repeat"
  | "complete"
  | "query"
  | "yes"
  | "no"
  | "unknown";

export type QueryKind = "today" | "tomorrow" | "missed" | "upcoming" | "completed";

export interface Command {
  intent: Intent;
  name?: string;
  /** "Call" or "Follow up with". */
  verb: string;
  purpose?: string;
  when: WhenSpec;
  recurrence?: Recurrence | { kind: "weekly"; weekday: -1 };
  priority?: Priority;
  query?: QueryKind;
  /** The sentence as it was said. */
  text: string;
  /** Read by the cloud model rather than on the phone. */
  cloud?: boolean;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const NUM: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
};
const UNITS = "one|two|three|four|five|six|seven|eight|nine";
const NOT_A_TIME = "(?!\\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?|st\\b|nd\\b|rd\\b|th\\b))";

export function normalize(text: string): string {
  let t = ` ${text.toLowerCase()} `;
  t = t.replace(/[’‘]/g, "'").replace(/\ba\.\s?m\.?/g, "am").replace(/\bp\.\s?m\.?/g, "pm").replace(/o'?clock/g, "");
  t = t
    .replace(/\bhalf an hour\b/g, "30 minutes")
    .replace(/\b(?:an|one) hour and a half\b/g, "90 minutes")
    .replace(/\b(?:a|an) (minute|hour|day|week|month)\b/g, "1 $1")
    .replace(/\ba couple of\b/g, "2")
    .replace(/\ba few\b/g, "3");
  t = t.replace(new RegExp(`\\b(twenty|thirty|forty|fifty)[ -](${UNITS})\\b`, "g"), (_m, a: string, b: string) =>
    String(NUM[a] + NUM[b]),
  );
  t = t.replace(new RegExp(`\\b(${Object.keys(NUM).join("|")})\\b`, "g"), (m) => String(NUM[m]));
  return t.replace(/[,;!?]/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ");
}

function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const NAME_STOP = new RegExp(
  "\\s+(?:regarding|about|re|to|for|on|at|in|after|before|by|around|tomorrow|today|tonight|yesterday|every|each|this|next|" +
    "again|when|once|as|and|but|so|then|because|" +
    `${WEEKDAYS.join("|")}|morning|afternoon|evening|night|noon|midnight|daily|weekly|monthly|urgently|urgent|asap|back|later|soon|now)\\b|[,.;!?]|\\s\\d`,
  "i",
);
const CALL_VERB =
  /\b(call(?:ing)?|phone|ring|dial|follow(?:ing)? up with|check in with|speak (?:to|with)|talk (?:to|with)|get back to|reach out to)\s+(.+)/i;

export function cleanName(raw: string): string | undefined {
  let n = raw.trim().replace(/^(?:to\s+)?(?:my|the|our)\s+/i, "").replace(/'s$/i, "");
  n = n.split(/\s+/).slice(0, 4).join(" ").replace(/[^\p{L}\p{N} .'()&-]/gu, "").trim();
  if (!n || /^(?:it|that|this|them|him|her|someone|back|me|reminder|reminders)$/i.test(n)) return undefined;
  return titleCase(n);
}

function extractName(text: string): { name?: string; verb: string } {
  const m = CALL_VERB.exec(text);
  if (m) {
    const rest = ` ${m[2]}`;
    const stop = NAME_STOP.exec(rest);
    const name = cleanName(stop ? rest.slice(0, stop.index) : rest);
    const verb = /follow/i.test(m[1]) ? "Follow up with" : /check in/i.test(m[1]) ? "Check in with" : "Call";
    if (name) return { name, verb };
  }
  // "my Rahul reminder", "the Amit call"
  const owned = /\b(?:my|the)\s+([\p{L}][\p{L}'.-]*(?:\s[\p{L}][\p{L}'.-]*)?)\s+(?:reminder|call)\b/iu.exec(text);
  if (owned && !/^(?:next|last|first|latest|previous|same|other|new)$/i.test(owned[1])) {
    return { name: cleanName(owned[1]), verb: "Call" };
  }
  return { verb: "Call" };
}

const PURPOSE_STOP = new RegExp(
  `\\s+(?:on|at|in|after|before|by|around|tomorrow|today|tonight|yesterday|every|this|next|${WEEKDAYS.join("|")})\\b|[,.;!?]`,
  "i",
);

function extractPurpose(text: string): string | undefined {
  const m = /\b(?:regarding|about|to discuss|to talk about|to ask about|concerning)\s+(.+)/i.exec(text);
  if (!m) return undefined;
  const rest = ` ${m[1]}`;
  const stop = PURPOSE_STOP.exec(rest);
  const p = (stop ? rest.slice(0, stop.index) : rest).trim();
  return p ? p[0].toUpperCase() + p.slice(1) : undefined;
}

function parseRecurrence(t: string): Command["recurrence"] {
  const wd = new RegExp(`\\b(?:every|each)\\s+(?:single\\s+)?(${WEEKDAYS.join("|")})s?\\b`).exec(t);
  if (wd) return { kind: "weekly", weekday: WEEKDAYS.indexOf(wd[1]) };
  if (/\bevery\s+weekday\b|\bon weekdays\b|\bevery working day\b/.test(t)) return { kind: "weekdays" };
  if (/\bevery\s*day\b|\bdaily\b|\beach day\b|\bevery (?:morning|afternoon|evening|night)\b/.test(t)) return { kind: "daily" };
  if (/\bevery week\b|\bweekly\b/.test(t)) return { kind: "weekly", weekday: -1 };
  if (/\bevery month\b|\bmonthly\b/.test(t)) return { kind: "monthly" };
  return undefined;
}

/** Reads every date and time phrase in a normalized sentence. `loose` also accepts a bare hour ("make it 11"). */
export function parseWhen(normalized: string, loose = false): WhenSpec {
  let s = normalized;
  const spec: WhenSpec = {};
  const strip = (m: RegExpExecArray) => {
    s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
  };

  const rel = /\b(in|after|by|within)\s+(\d+)\s*(minutes?|mins?|hours?|hrs?|days?|weeks?|months?)\b/.exec(s);
  if (rel) {
    const n = Number(rel[2]);
    const unit = rel[3];
    if (/^(?:min)/.test(unit)) spec.offsetMs = n * MINUTE;
    else if (/^(?:h)/.test(unit)) spec.offsetMs = n * HOUR;
    else {
      spec.day = { kind: "offset", days: /^w/.test(unit) ? n * 7 : /^mo/.test(unit) ? n * 30 : n };
      spec.keepClock = true;
    }
    if (rel[1] === "by" && spec.offsetMs != null) spec.offsetFromBase = true;
    strip(rel);
  }

  const event = /\b(?:after|when|once|as soon as)\s+(?:i\s+|i'm\s+|i am\s+)?((?:reach|get|got|arriv|land|leav|finish|wake|com|return|am\s|done)[a-z]*(?:\s+[a-z]+){0,4})/.exec(s);
  if (event) spec.event = event[1].trim();

  const monthDate =
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS.join("|")})\\b`).exec(s) ??
    new RegExp(`\\b(${MONTHS.join("|")})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(s);
  if (monthDate && !spec.day) {
    const dayFirst = /^\d/.test(monthDate[1]);
    spec.day = {
      kind: "date",
      month: MONTHS.indexOf(dayFirst ? monthDate[2] : monthDate[1]),
      day: Number(dayFirst ? monthDate[1] : monthDate[2]),
    };
    strip(monthDate);
  }

  if (!spec.day) {
    const weekday = new RegExp(`\\b(${WEEKDAYS.join("|")})s?\\b`).exec(s);
    if (/\bday after tomorrow\b/.test(s)) spec.day = { kind: "offset", days: 2 };
    else if (/\btomorrow\b/.test(s)) spec.day = { kind: "offset", days: 1 };
    else if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(s)) spec.day = { kind: "offset", days: 0 };
    else if (weekday) spec.day = { kind: "weekday", weekday: WEEKDAYS.indexOf(weekday[1]) };
    else if (/\bnext week\b/.test(s)) {
      spec.day = { kind: "offset", days: 7 };
      spec.keepClock = true;
    } else if (/\byesterday\b/.test(s)) spec.past = true;
  }

  if (/\btonight\b|\bnight\b/.test(s)) spec.part = "night";
  else if (/\bevening\b/.test(s)) spec.part = "evening";
  else if (/\bafternoon\b/.test(s)) spec.part = "afternoon";
  else if (/\bmorning\b/.test(s)) spec.part = "morning";

  const mer = (v: string | undefined) => (v === "am" || v === "pm" ? v : undefined);
  let m: RegExpExecArray | null;
  if (/\bnoon\b|\bmidday\b/.test(s)) spec.time = { hour: 12, minute: 0, meridiem: "pm" };
  else if (/\bmidnight\b/.test(s)) spec.time = { hour: 12, minute: 0, meridiem: "am" };
  else if ((m = /\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/.exec(s))) spec.time = { hour: +m[1], minute: +m[2], meridiem: mer(m[3]) };
  else if ((m = /\b(\d{1,2})\s(\d{2})\s*(am|pm)\b/.exec(s))) spec.time = { hour: +m[1], minute: +m[2], meridiem: mer(m[3]) };
  else if ((m = /\bat\s+(\d{1,2})\s(\d{2})\b/.exec(s))) spec.time = { hour: +m[1], minute: +m[2] };
  else if ((m = /\b(\d{1,2})\s*(am|pm)\b/.exec(s))) spec.time = { hour: +m[1], minute: 0, meridiem: mer(m[2]) };
  else if ((m = new RegExp(`\\b(?:at|around)\\s+(\\d{1,2})\\b${NOT_A_TIME}`).exec(s))) spec.time = { hour: +m[1], minute: 0 };
  else if (loose && (m = new RegExp(`\\b(?:make it|to|for|it's|its)\\s+(\\d{1,2})\\b${NOT_A_TIME}`).exec(s)))
    spec.time = { hour: +m[1], minute: 0 };
  else if (loose && (m = /^\s*(\d{1,2})\s*$/.exec(s))) spec.time = { hour: +m[1], minute: 0 };
  else if ((m = /\b(am|pm)\b/.exec(s))) spec.meridiem = mer(m[1]);

  if (spec.time && (spec.time.hour > 23 || spec.time.minute > 59)) delete spec.time;
  return spec;
}

export function hasWhen(w: WhenSpec): boolean {
  return !!(w.day || w.time || w.offsetMs != null || w.part || w.meridiem || w.past);
}

export function parseCommand(text: string): Command {
  const t = normalize(text);
  const { name, verb } = extractName(text);
  const purpose = extractPurpose(text);
  const recurrence = parseRecurrence(t);
  const priority: Priority | undefined = /\b(?:urgent|urgently|important|high priority|asap|critical)\b/.test(t)
    ? "high"
    : /\blow priority\b|\bnot urgent\b|\bwhenever\b/.test(t)
      ? "low"
      : /\b(?:medium|normal) priority\b/.test(t)
        ? "medium"
        : undefined;
  const base = { name, verb, purpose, recurrence, priority, text };
  const wantsCreate = /\bremind me to\b|\bi (?:need|have|want) to\b|\bset (?:a |up a )?reminder\b/.test(t) && !!name;

  if (/^ (?:yes|yeah|yep|yup|sure|ok|okay|correct|right|please do|do it|confirm|go ahead)(?: please)? $/.test(t))
    return { ...base, intent: "yes", when: {} };
  if (/^ (?:no|nope|nah|never ?mind|forget it|stop|skip|none|cancel)(?: thanks| thank you)? $/.test(t))
    return { ...base, intent: "no", when: {} };

  if (/\b(?:what|which|who|how many|do i have|have i|any|show|list|tell me|read)\b.*\b(?:calls?|reminders?|miss(?:ed)?|call)\b/.test(t) || /\bwhat'?s next\b/.test(t)) {
    const query: QueryKind = /\bmiss/.test(t)
      ? "missed"
      : /\btomorrow\b/.test(t)
        ? "tomorrow"
        : /\b(?:today|tonight)\b/.test(t)
          ? "today"
          : /\b(?:done|completed|finished|made)\b/.test(t)
            ? "completed"
            : "upcoming";
    return { ...base, intent: "query", query, when: {} };
  }

  if (/\b(?:cancel|delete|remove|scrap|drop|get rid of)\b/.test(t) || /\bforget (?:about )?(?:it|that|the|my)\b/.test(t))
    return { ...base, intent: "cancel", when: {} };

  if (/\b(?:remind me again|snooze|again (?:in|after))\b/.test(t)) return { ...base, intent: "snooze", when: parseWhen(t, true) };

  if (recurrence && /\b(?:same reminder|same call|repeat|make (?:it|that|this)|set (?:it|that|this))\b/.test(t) && !wantsCreate)
    return { ...base, intent: "repeat", when: parseWhen(t, true) };

  if (!wantsCreate && /\b(?:make it|change|move|reschedule|push|shift|postpone|delay|update|instead|actually|bring (?:it|that) forward)\b/.test(t))
    return { ...base, intent: "update", when: parseWhen(t, true) };

  if (/\bi(?:'ve| have)? (?:already )?(?:called|spoke|spoken|talked)\b|\bmark\b.*\b(?:done|complete|completed)\b|\bdone with\b/.test(t))
    return { ...base, intent: "complete", when: {} };

  if (name) return { ...base, intent: "create", when: parseWhen(t) };
  return { ...base, intent: "unknown", when: parseWhen(t, true) };
}

/** One sentence can hold several reminders: "… and also remind me to call Dad at 5". */
export function splitCommands(text: string): string[] {
  return text
    .split(/\s*(?:[.;]|,)?\s+(?:and then|and also|and|also|then|plus)\s+(?=(?:please\s+)?(?:remind me|set a reminder)\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

// MARK: - Turning a WhenSpec into a moment

export type AskKind = "when" | "time" | "partTime" | "past" | "event";
export type Resolved = { ok: true; at: Date } | { ok: false; ask: AskKind };

export function resolveDay(day: DaySpec, now: Date): Date {
  const today = startOfDay(now);
  if (day.kind === "offset") return new Date(today.getFullYear(), today.getMonth(), today.getDate() + day.days);
  if (day.kind === "weekday") {
    const ahead = (day.weekday - today.getDay() + 7) % 7 || 7;
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead);
  }
  const d = new Date(today.getFullYear(), day.month, day.day);
  if (d.getTime() < today.getTime()) d.setFullYear(d.getFullYear() + 1);
  return d;
}

/**
 * `base` is the reminder being changed: a missing day or time is taken from it, and a bare hour keeps its AM or PM.
 * Nothing is guessed that the sentence leaves open: it returns the question to ask instead.
 */
export function resolveWhen(spec: WhenSpec, now: Date, base?: Date): Resolved {
  if (spec.offsetMs != null) {
    const from = spec.offsetFromBase && base ? base.getTime() : now.getTime();
    return { ok: true, at: new Date(from + spec.offsetMs) };
  }
  if (spec.event && !spec.time && !spec.day) return { ok: false, ask: "event" };
  if (spec.past && !spec.day) return { ok: false, ask: "past" };

  let day = spec.day ? resolveDay(spec.day, now) : undefined;
  let clock: { h: number; m: number } | undefined;

  if (spec.time) {
    const { hour, minute } = spec.time;
    const partMeridiem: Meridiem | undefined = spec.part ? (spec.part === "morning" ? "am" : "pm") : undefined;
    const said = spec.time.meridiem ?? spec.meridiem ?? partMeridiem;
    let h: number;
    if (said) h = said === "am" ? hour % 12 : (hour % 12) + 12;
    else if (hour > 12 || hour === 0) h = hour;
    else if (base) h = base.getHours() >= 12 ? (hour % 12) + 12 : hour % 12;
    else {
      // The usual reading of a bare hour: 7 to 11 is the morning, 12 to 6 the afternoon.
      h = hour >= 7 && hour <= 11 ? hour : (hour % 12) + 12;
      const today = !day || day.getTime() === startOfDay(now).getTime();
      const candidate = new Date(startOfDay(now).getTime());
      candidate.setHours(h, minute);
      // "at 8" said at 4 PM means this evening.
      if (today && h < 12 && candidate.getTime() <= now.getTime()) h += 12;
    }
    clock = { h, m: minute };
  } else if (spec.keepClock) clock = { h: now.getHours(), m: now.getMinutes() };
  else if (base && (spec.day || !spec.part)) {
    if (!spec.day) return { ok: false, ask: "when" };
    clock = { h: base.getHours(), m: base.getMinutes() };
  }

  if (!clock) {
    if (!day && !spec.part) return { ok: false, ask: "when" };
    return { ok: false, ask: spec.part ? "partTime" : "time" };
  }

  const explicitDay = !!day;
  if (!day) {
    day = base ? startOfDay(base) : startOfDay(now);
    const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock.h, clock.m);
    // A time that has gone by today means the next time the clock shows it.
    if (!base && candidate.getTime() <= now.getTime()) day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  }
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock.h, clock.m);
  if (at.getTime() <= now.getTime()) return { ok: false, ask: explicitDay ? "past" : "when" };
  return { ok: true, at };
}

/** New words fill in what was missing, and replace what they repeat. */
export function mergeWhen(a: WhenSpec, b: WhenSpec): WhenSpec {
  const out: WhenSpec = { ...a };
  if (b.offsetMs != null) return { offsetMs: b.offsetMs, offsetFromBase: b.offsetFromBase };
  if (b.day) {
    out.day = b.day;
    out.keepClock = b.keepClock;
    delete out.past;
  }
  if (b.time) out.time = b.time;
  if (b.meridiem) out.meridiem = b.meridiem;
  if (b.part) out.part = b.part;
  if (hasWhen(b)) delete out.event;
  return out;
}
