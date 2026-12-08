export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type DayHours = { open: string; close: string };
export type WeekHours = Partial<Record<DayKey, DayHours>>;

export const DAY_ORDER: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const TIME_ZONE = "Africa/Lusaka";

const DAY_LABELS: Record<DayKey, string> = {
  mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu",
  fri: "Fri", sat: "Sat", sun: "Sun"
};

/** The day names in full, for the sentences the owner reads. */
export const DAY_NAMES: Record<DayKey, string> = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday",
  fri: "Friday", sat: "Saturday", sun: "Sunday"
};

const WEEKDAY_MAP: Record<string, DayKey> = {
  Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu",
  Fri: "fri", Sat: "sat", Sun: "sun"
};

const DAY_KEYS = new Set<string>(DAY_ORDER);

/**
 * Read a clock time as minutes past midnight.
 *
 * The value comes out of a jsonb column that anybody with a claim token can
 * write, so nothing about it is trusted. Anything that is not a string, or a
 * string that is not a time, returns null instead of throwing. A single
 * poisoned row must never be able to break the search for every other user.
 */
export function parseTimeToMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) return null;
  if (hours > 24) return null;
  if (hours === 24 && minutes !== 0) return null;
  return hours * 60 + minutes;
}

/**
 * A week of hours as it may arrive from the database.
 *
 * The shape is checked at runtime, never assumed, because the column is
 * freeform jsonb.
 */
function asWeek(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * One day of hours, but only when it is a real day with two real times.
 *
 * A day whose times are malformed is treated as no day at all, so a broken
 * row reads as "hours not listed" rather than as "closed every day".
 */
function validEntry(hours: Record<string, unknown>, day: DayKey): DayHours | null {
  const entry = hours[day];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const { open, close } = entry as { open?: unknown; close?: unknown };
  if (parseTimeToMinutes(open) === null || parseTimeToMinutes(close) === null) return null;
  return { open: String(open), close: String(close) };
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

export function lusakaParts(at: Date): { day: DayKey; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(at);
  const get = (type: string) => {
    const found = parts.find((p) => p.type === type);
    return found ? found.value : "";
  };
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const day = WEEKDAY_MAP[get("weekday")];
  if (!day) throw new Error("Could not resolve the Lusaka weekday for " + at.toISOString());
  return { day, minutes: hour * 60 + minute };
}

function previousDay(day: DayKey): DayKey {
  const index = DAY_ORDER.indexOf(day);
  return DAY_ORDER[(index + 6) % 7];
}

function checkEntry(entry: DayHours | null, minutes: number, part: "sameDay" | "nextDay"): boolean {
  if (!entry) return false;
  const open = parseTimeToMinutes(entry.open);
  const close = parseTimeToMinutes(entry.close);
  if (open === null || close === null) return false;
  if (open === close) return false;
  if (close > open) {
    return part === "sameDay" && minutes >= open && minutes < close;
  }
  return part === "sameDay" ? minutes >= open : minutes < close;
}

/**
 * Whether a place is open at a given instant.
 *
 * Returns null when the listing has no usable hours, which means "unknown",
 * not "closed". A listing with broken hours is never hidden by the Open now
 * filter.
 */
export function isOpenAt(hours: WeekHours, at: Date): boolean | null {
  const week = asWeek(hours);
  if (!week) return null;
  const defined = DAY_ORDER.some((day) => validEntry(week, day) !== null);
  if (!defined) return null;
  const { day, minutes } = lusakaParts(at);
  if (checkEntry(validEntry(week, day), minutes, "sameDay")) return true;
  if (checkEntry(validEntry(week, previousDay(day)), minutes, "nextDay")) return true;
  return false;
}

export function nextOpenLabel(hours: WeekHours, at: Date): string | null {
  const week = asWeek(hours);
  if (!week) return null;
  const { day, minutes } = lusakaParts(at);
  const start = DAY_ORDER.indexOf(day);
  for (let offset = 0; offset <= 7; offset++) {
    const key = DAY_ORDER[(start + offset) % 7];
    const entry = validEntry(week, key);
    if (!entry) continue;
    const open = parseTimeToMinutes(entry.open);
    if (open === null) continue;
    if (offset === 0) {
      if (minutes < open) return "Opens " + formatMinutes(open);
    } else {
      const when = offset === 1 ? "tomorrow " : DAY_LABELS[key] + " ";
      return "Opens " + when + formatMinutes(open);
    }
  }
  return null;
}

export function formatHours(hours: WeekHours): string {
  const week = asWeek(hours);
  if (!week) return "";
  const parts: string[] = [];
  for (const day of DAY_ORDER) {
    const entry = validEntry(week, day);
    if (!entry) continue;
    parts.push(DAY_LABELS[day] + " " + entry.open + "–" + entry.close);
  }
  return parts.join(" · ");
}

/**
 * Validate a week of hours before it is written.
 *
 * Every write path - the owner claim and the admin publish tool - runs the
 * value through this. A malformed week is rejected instead of being stored,
 * so the open now logic only ever sees hours it can read.
 *
 * Returns the cleaned week, or null when the value is not a usable week. An
 * empty object is a usable week: it means "hours not listed".
 */
export function normaliseWeekHours(value: unknown): WeekHours | null {
  const week = asWeek(value);
  if (!week) return null;
  const out: WeekHours = {};
  for (const [day, entry] of Object.entries(week)) {
    if (!DAY_KEYS.has(day)) return null;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const { open, close } = entry as { open?: unknown; close?: unknown };
    if (parseTimeToMinutes(open) === null || parseTimeToMinutes(close) === null) return null;
    out[day as DayKey] = { open: String(open).trim(), close: String(close).trim() };
  }
  return out;
}

/** A day of hours that could not be read, and why. */
export interface HoursProblem {
  day: DayKey;
  /** What is wrong with that day, in words the owner can read. */
  reason: string;
}

/** A week of hours read the way an owner means it. */
export interface WeekHoursReading {
  /** The days that could be read. */
  hours: WeekHours;
  /** The days that could not be read, and why. */
  problems: HoursProblem[];
}

/**
 * Read a week of hours the way an owner means it.
 *
 * normaliseWeekHours is the strict one: it refuses the whole week when any
 * day is broken, because the admin publish tool has to be told rather than
 * quietly lose a day. An owner is not an operator. They type one time and
 * forget the other, and one half filled day must not throw away the other
 * six.
 *
 * So a day that cannot be read is treated as a day that is not set, the
 * days that can be read are kept, and the days that could not be read are
 * reported back with the reason. The caller decides what to do with them.
 *
 * Returns null when the value is not a week of hours at all: not an object,
 * an array, or a week with a day key nobody knows.
 */
export function readWeekHours(value: unknown): WeekHoursReading | null {
  const week = asWeek(value);
  if (!week) return null;
  const hours: WeekHours = {};
  const problems: HoursProblem[] = [];
  for (const [day, raw] of Object.entries(week)) {
    if (!DAY_KEYS.has(day)) return null;
    const key = day as DayKey;
    const entry = asEntry(raw);
    if (!entry) {
      problems.push({ day: key, reason: DAY_NAMES[key] + " is not a set of opening hours" });
      continue;
    }
    const { open, close } = entry;
    // Both boxes empty means the owner closed that day. It is not set, and
    // there is nothing wrong with it.
    if (isBlankTime(open) && isBlankTime(close)) continue;
    const openMinutes = parseTimeToMinutes(open);
    const closeMinutes = parseTimeToMinutes(close);
    if (openMinutes !== null && closeMinutes !== null) {
      hours[key] = { open: String(open).trim(), close: String(close).trim() };
      continue;
    }
    problems.push({ day: key, reason: describeDayProblem(key, open, close) });
  }
  return { hours, problems };
}

/** One day of hours, but only when it is an object. */
function asEntry(entry: unknown): { open: unknown; close: unknown } | null {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const value = entry as { open?: unknown; close?: unknown };
  return { open: value.open, close: value.close };
}

/** A time that is not there at all. */
function isBlankTime(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string") return false;
  return value.trim() === "";
}

/** What is wrong with one day, in words the owner can read. */
function describeDayProblem(day: DayKey, open: unknown, close: unknown): string {
  const name = DAY_NAMES[day];
  if (isBlankTime(open)) return name + " has no opening time";
  if (isBlankTime(close)) return name + " has no closing time";
  if (parseTimeToMinutes(open) === null) return name + " has an opening time we could not read";
  return name + " has a closing time we could not read";
}

function everyDay(open: string, close: string): WeekHours {
  const out: WeekHours = {};
  for (const day of DAY_ORDER) out[day] = { open, close };
  return out;
}

export const HOUR_PRESETS: { id: string; label: string; hours: WeekHours }[] = [
  { id: "open_24h", label: "Open 24 hours", hours: everyDay("00:00", "24:00") },
  { id: "daily_8_18", label: "Every day 08:00–18:00", hours: everyDay("08:00", "18:00") },
  { id: "daily_9_21", label: "Every day 09:00–21:00", hours: everyDay("09:00", "21:00") },
  { id: "daily_10_22", label: "Every day 10:00–22:00", hours: everyDay("10:00", "22:00") },
  {
    id: "mon_fri_8_17",
    label: "Mon–Fri 08:00–17:00",
    hours: {
      mon: { open: "08:00", close: "17:00" },
      tue: { open: "08:00", close: "17:00" },
      wed: { open: "08:00", close: "17:00" },
      thu: { open: "08:00", close: "17:00" },
      fri: { open: "08:00", close: "17:00" }
    }
  },
  {
    id: "fri_sat_night",
    label: "Fri–Sat 18:00–03:00",
    hours: {
      fri: { open: "18:00", close: "03:00" },
      sat: { open: "18:00", close: "03:00" }
    }
  },
  { id: "not_listed", label: "Not listed", hours: {} }
];
