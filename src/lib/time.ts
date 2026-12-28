// Time zone helpers built on Intl, so session times show in each woman's own time zone.
import { env } from "./env";
import { PROGRAM_YEAR } from "./program";

/** The current moment. In local work LOUNGE_TODAY=YYYY-MM-DD lets you preview another month. */
export function now(): Date {
  const o = env.todayOverride;
  if (o && /^\d{4}-\d{2}-\d{2}$/.test(o)) {
    const real = new Date();
    // Keep the real time of day so "live 15 minutes before" can still be tried.
    return new Date(`${o}T${real.toISOString().slice(11)}`);
  }
  return new Date();
}

export type ZonedParts = {
  year: number;
  month: number; // 1 to 12
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 Sunday to 6 Saturday
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function safeTz(tz: string | null | undefined): string {
  if (!tz) return "America/Chicago";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "America/Chicago";
  }
}

export function zonedParts(date: Date, tz: string): ZonedParts {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz(tz),
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(date)) p[part.type] = part.value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    weekday: WEEKDAYS.indexOf(p.weekday),
  };
}

/** The UTC instant for a wall clock time in a time zone. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, tz: string): Date {
  let guess = Date.UTC(year, month - 1, day, hour, minute);
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(new Date(guess), tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const target = Date.UTC(year, month - 1, day, hour, minute);
    const diff = target - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** Which program month (1 to 12) to show. Before 2027 it is January; after, December. */
export function programMonth(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  if (p.year < PROGRAM_YEAR) return 1;
  if (p.year > PROGRAM_YEAR) return 12;
  return p.month;
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** YYYY-MM-DD of the Monday of the week containing `date`, in the given time zone. */
export function mondayOf(date: Date, tz: string): string {
  const p = zonedParts(date, tz);
  const back = (p.weekday + 6) % 7; // days since Monday
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day - back));
  return d.toISOString().slice(0, 10);
}

/** This Week from Leah and the question of the week change on Mondays at this hour, her time. */
export const WEEK_TURNS_AT_HOUR = 6;

/**
 * YYYY-MM-DD of the Monday whose week is showing for her right now. A week starts on Monday at
 * 6 a.m. in her own time zone, so before then she still has last week's.
 */
export function weekOf(date: Date, tz: string): string {
  return mondayOf(new Date(date.getTime() - WEEK_TURNS_AT_HOUR * 3_600_000), tz);
}

/** YYYY-MM-DD some days after (or before) another. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "January 11" for a YYYY-MM-DD, with no time zone involved. */
export function formatIsoDay(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric" }).format(new Date(`${iso}T12:00:00Z`));
}

/** Midnight at the start of the next Monday in her time zone (for "Take a quiet week"). */
export function nextMondayStart(date: Date, tz: string): Date {
  const p = zonedParts(date, tz);
  const ahead = ((8 - p.weekday) % 7) || 7;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + ahead));
  return zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, tz);
}

const TZ_NAMES: Record<string, string> = {
  "America/Chicago": "Central",
  "America/New_York": "Eastern",
  "America/Detroit": "Eastern",
  "America/Indiana/Indianapolis": "Eastern",
  "America/Denver": "Mountain",
  "America/Boise": "Mountain",
  "America/Phoenix": "Arizona",
  "America/Los_Angeles": "Pacific",
  "America/Anchorage": "Alaska",
  "Pacific/Honolulu": "Hawaii",
};

export function tzLabel(tz: string): string {
  if (TZ_NAMES[tz]) return TZ_NAMES[tz];
  const part = new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), timeZoneName: "short" })
    .formatToParts(new Date())
    .find((x) => x.type === "timeZoneName");
  return part?.value ?? tz;
}

export const US_TIME_ZONES = [
  { tz: "America/New_York", label: "Eastern" },
  { tz: "America/Chicago", label: "Central" },
  { tz: "America/Denver", label: "Mountain" },
  { tz: "America/Phoenix", label: "Arizona" },
  { tz: "America/Los_Angeles", label: "Pacific" },
  { tz: "America/Anchorage", label: "Alaska" },
  { tz: "Pacific/Honolulu", label: "Hawaii" },
];

function clock(h: number, m: number, withMeridiem: boolean): string {
  if (h === 12 && m === 0) return "Noon";
  if (h === 0 && m === 0) return "Midnight";
  const mer = h < 12 ? "a.m." : "p.m.";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const base = m === 0 ? `${h12}` : `${h12}:${String(m).padStart(2, "0")}`;
  return withMeridiem ? `${base} ${mer}` : base;
}

/** "Noon to 1:30 Central", "1 to 2:30 p.m. Eastern", "10 to 11:30 a.m. Pacific". */
export function formatTimeRange(start: Date, minutes: number, tz: string): string {
  const end = new Date(start.getTime() + minutes * 60_000);
  const s = zonedParts(start, tz);
  const e = zonedParts(end, tz);
  const sameHalf = (s.hour < 12) === (e.hour < 12);
  const startIsNoon = s.hour === 12 && s.minute === 0;
  const startText = clock(s.hour, s.minute, !sameHalf && !startIsNoon);
  // When the session starts at noon, the end reads naturally without "p.m.": "Noon to 1:30".
  const endText = startIsNoon ? clock(e.hour, e.minute, false) : clock(e.hour, e.minute, true);
  return `${startText} to ${endText} ${tzLabel(tz)}`;
}

/** "Friday, February 19" */
export function formatDayLong(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), weekday: "long", month: "long", day: "numeric" }).format(date);
}

/** "February 19" */
export function formatMonthDay(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: safeTz(tz), month: "long", day: "numeric" }).format(date);
}

/** "2 hours ago", "yesterday", "February 3". No dashes, warm and plain. */
export function timeAgo(date: Date, reference: Date, tz: string): string {
  const secs = Math.max(0, (reference.getTime() - date.getTime()) / 1000);
  if (secs < 60) return "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return mins === 1 ? "a minute ago" : `${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? "an hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return formatMonthDay(date, tz);
}
