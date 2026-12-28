import "server-only";
import { sql } from "../db";

/** One week of This Week from Leah, as it is kept: `body` is the question for the Table. */
export type WeekRow = {
  /** The Monday, YYYY-MM-DD. */
  week_of: string;
  body: string;
  title: string | null;
  note: string | null;
  one_thing: string | null;
  line: string | null;
  session: string | null;
  month: number | null;
  theme: string | null;
  season: string | null;
  book: string | null;
  blueprint_pages: string | null;
  /** Set when Leah changes the week by hand; loading her file leaves the whole week alone. */
  edited_at: Date | null;
  /** Set when she posts only its question; loading her file leaves the question alone. */
  question_edited_at: Date | null;
};

// A fresh piece of SQL each time: the columns of a week, with its Monday as text.
const columns = () => sql`
  to_char(week_of, 'YYYY-MM-DD') as week_of, body, title, note, one_thing, line, session, month, theme, season, book, blueprint_pages, edited_at, question_edited_at`;

/** A week with something to show on the card. */
export function hasNote(w: WeekRow | null | undefined): w is WeekRow {
  return Boolean(w && (w.note ?? "").trim());
}

/** The week that starts on this Monday, if Leah has one. */
export async function weekRow(monday: string): Promise<WeekRow | null> {
  const rows = await sql<WeekRow[]>`select ${columns()} from weekly_questions where week_of = ${monday}`;
  return rows[0] ?? null;
}

/** Every week with a note before this Monday, newest first. Never a week still to come. */
export async function weeksBefore(monday: string): Promise<WeekRow[]> {
  return sql<WeekRow[]>`
    select ${columns()} from weekly_questions
    where week_of < ${monday} and coalesce(trim(note), '') <> ''
    order by week_of desc`;
}

/** Is there at least one earlier week to read back? */
export async function hasWeeksBefore(monday: string): Promise<boolean> {
  const rows = await sql`select 1 from weekly_questions where week_of < ${monday} and coalesce(trim(note), '') <> '' limit 1`;
  return rows.length > 0;
}

/** The whole year, for Leah's Desk only. */
export async function allWeeks(): Promise<WeekRow[]> {
  return sql<WeekRow[]>`select ${columns()} from weekly_questions order by week_of`;
}
