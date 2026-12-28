// Loading Leah's file of weekly notes (This Week from Leah). Her words stay out of this repo, which
// is public: they live in Vercel's settings (WEEKLY_NOTES) and come in at deploy, once for each
// version of the file. It takes the database as an argument and has no server only imports, so the
// deploy's seed script can use it.
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import type { Sql } from "postgres";
import { PROGRAM_TZ } from "../program";
import { formatMonthDay } from "../time";
import { parseWeeklyFile, sessionInWeek } from "../weekly";

export const WEEKLY_NOTES_SETTING = "weekly_notes_import";

export type WeeklyImport = {
  /** Weeks read from the file. */
  weeks: number;
  first: string | null;
  last: string | null;
  /** Weeks that were not here before. */
  added: number;
  /** Weeks that held only a question, or an earlier version of the file, and now hold this one. */
  filled: number;
  /** Weeks Leah changed by hand in Leah's Desk: left exactly as she has them. */
  kept: number;
  /** Questions already posted for a week before the notes arrived, kept in place of the file's. */
  questionsKept: number;
  unreadable: number;
  /** Session weeks named in the file, how many of them the calendar agrees with, and other gatherings kept as written. */
  sessionWeeks: number;
  sessionsMatched: number;
  otherGatherings: number;
  at: string;
};

/**
 * WEEKLY_NOTES in Vercel: the file as it is, or `gzip:` and the gzipped file in base64 (the whole
 * year fits in a quarter of the room that way), or `base64:` and the file in base64.
 */
export function readWeeklySetting(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  try {
    if (value.startsWith("gzip:")) return gunzipSync(Buffer.from(value.slice(5).trim(), "base64")).toString("utf8");
    if (value.startsWith("base64:")) return Buffer.from(value.slice(7).trim(), "base64").toString("utf8");
  } catch {
    return "";
  }
  return value;
}

/** The settings the file can arrive in: WEEKLY_NOTES alone, or in pieces as WEEKLY_NOTES_1, WEEKLY_NOTES_2 and so on. */
export const WEEKLY_NOTES_KEYS = ["WEEKLY_NOTES", ...Array.from({ length: 12 }, (_, i) => `WEEKLY_NOTES_${i + 1}`)];

/**
 * The whole file, from however many settings it was put in. Each piece is read on its own (a
 * gzipped piece checks itself), so one bad piece never spoils the rest: its weeks simply wait for
 * the next deploy. Each piece carries the sheet's first row; it is kept once.
 */
export function readWeeklyParts(env: Record<string, string | undefined>): { text: string; set: string[]; unreadable: string[] } {
  const set: string[] = [];
  const unreadable: string[] = [];
  let header = "";
  const rows: string[] = [];
  for (const key of WEEKLY_NOTES_KEYS) {
    if (!(env[key] ?? "").trim()) continue;
    set.push(key);
    const lines = readWeeklySetting(env[key])
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((l) => l.trim());
    if (lines.length < 2) {
      unreadable.push(key);
      continue;
    }
    if (!header) header = lines[0];
    rows.push(...(lines[0] === header ? lines.slice(1) : lines));
  }
  return { text: header ? [header, ...rows].join("\n") : "", set, unreadable };
}

/**
 * Brings the year's weekly notes in from Leah's file. Runs once for each version of the file.
 * Returns null when this version was already loaded.
 *
 * It never undoes Leah's own work: a week she changed in Leah's Desk is left exactly as it is, and
 * a question she posted for a week before the notes arrived stays in place of the file's. There is
 * one row for each week, so a question that is already at the Table is never posted a second time.
 *
 * The twelve sessions are not copied from the file: a session week shows the session from the
 * calendar, in each woman's own time zone, so it follows any date Leah moves. The file's session
 * column is only checked against the calendar. A gathering that is not one of the twelve (the day
 * at Pier Sixty-Six) is kept as written.
 */
export async function importWeeklyNotes(sql: Sql, text: string, today = new Date()): Promise<WeeklyImport | null> {
  const hash = createHash("sha256").update(text.trim()).digest("hex");
  const [last] = await sql<{ value: { hash?: string } }[]>`select value from settings where key = ${WEEKLY_NOTES_SETTING}`;
  if (last?.value?.hash === hash) return null;

  const { weeks, problems } = parseWeeklyFile(text);
  const result: WeeklyImport = {
    weeks: weeks.length,
    first: weeks[0]?.weekOf ?? null,
    last: weeks[weeks.length - 1]?.weekOf ?? null,
    added: 0,
    filled: 0,
    kept: 0,
    questionsKept: 0,
    unreadable: problems.length,
    sessionWeeks: 0,
    sessionsMatched: 0,
    otherGatherings: 0,
    at: today.toISOString(),
  };
  const months = await sql<{ session_at: Date }[]>`select session_at from months order by month`;
  const here = new Map(
    (
      await sql<{ week_of: string; body: string; title: string | null; edited: boolean }[]>`
        select to_char(week_of, 'YYYY-MM-DD') as week_of, body, title, edited_at is not null as edited from weekly_questions`
    ).map((r) => [r.week_of, r]),
  );

  for (const w of weeks) {
    // Session weeks follow the calendar; only another kind of gathering keeps its words.
    const onCalendar = sessionInWeek(months, w.weekOf);
    let gathering: string | null = null;
    if (w.session && onCalendar) {
      result.sessionWeeks++;
      if (w.session.includes(formatMonthDay(onCalendar.session_at, PROGRAM_TZ))) result.sessionsMatched++;
    } else if (w.session) {
      result.otherGatherings++;
      gathering = w.session;
    }

    const was = here.get(w.weekOf);
    if (was?.edited && was.title !== null) {
      result.kept++;
      continue;
    }
    // A question posted for this week before the notes arrived is Leah's own: it stays.
    const question = was && was.title === null && was.body.trim() !== w.question ? was.body : w.question;
    if (question !== w.question) result.questionsKept++;
    await sql`
      insert into weekly_questions (week_of, body, title, note, one_thing, line, session, month, theme, season, book, blueprint_pages, updated_at)
      values (${w.weekOf}, ${question}, ${w.title}, ${w.note}, ${w.oneThing}, ${w.line}, ${gathering}, ${w.month}, ${w.theme}, ${w.season}, ${w.book}, ${w.blueprintPages}, now())
      on conflict (week_of) do update set
        body = excluded.body, title = excluded.title, note = excluded.note, one_thing = excluded.one_thing, line = excluded.line,
        session = excluded.session, month = excluded.month, theme = excluded.theme, season = excluded.season, book = excluded.book,
        blueprint_pages = excluded.blueprint_pages, updated_at = now()`;
    if (was) result.filled++;
    else result.added++;
  }

  // Only the counts are kept, never the file.
  await sql`
    insert into settings (key, value, updated_at) values (${WEEKLY_NOTES_SETTING}, ${sql.json({ hash, ...result })}, now())
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  return result;
}

function day(iso: string | null): string {
  return iso ? new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric" }).format(new Date(`${iso}T12:00:00Z`)) : "";
}

/** What the load did, in numbers and dates only: for the deploy log and the status page. */
export function describeWeeklyImport(r: WeeklyImport): string {
  if (!r.weeks) return `Weekly notes: nothing could be read from the file (${r.unreadable} unreadable ${r.unreadable === 1 ? "row" : "rows"}).`;
  const parts = [
    `Weekly notes: ${r.weeks} weeks, ${day(r.first)} through ${day(r.last)}.`,
    `${r.added} added, ${r.filled} filled in where a week was already here, ${r.kept} left as Leah edited them.`,
  ];
  if (r.questionsKept) parts.push(`${r.questionsKept} ${r.questionsKept === 1 ? "week keeps" : "weeks keep"} a question that was posted before the notes arrived.`);
  if (r.unreadable) parts.push(`${r.unreadable} ${r.unreadable === 1 ? "row" : "rows"} could not be read.`);
  parts.push(
    `Session weeks: ${r.sessionsMatched} of ${r.sessionWeeks} match the calendar${r.otherGatherings ? `, and ${r.otherGatherings} other ${r.otherGatherings === 1 ? "gathering is" : "gatherings are"} kept as written` : ""}.`,
  );
  return parts.join(" ");
}
