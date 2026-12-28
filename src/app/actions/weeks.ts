"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { describeWeeklyImport, importWeeklyNotes } from "@/lib/setup/weekly-import";
import { formatIsoDay, now, weekOf } from "@/lib/time";
import { isMonday, parseWeeklyFile, readSheetBytes } from "@/lib/weekly";
import type { DeskState } from "./desk";

// This Week from Leah, from Leah's Desk: change any week, or swap two. A week changed here is
// marked as hers, so loading her file again never undoes it.

const monday = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isMonday);
// The form's own names for its fields, with how long each may be (the same limits the form sets).
const FIELDS = [
  ["title", "Title", 120],
  ["note", "Your note", 2400],
  ["one_thing", "One thing", 400],
  ["question", "Question for the Table", 300],
  ["line", "Your line", 240],
  ["session", "Another gathering this week", 200],
] as const;
type Field = (typeof FIELDS)[number][0];

export async function saveWeek(_prev: DeskState, form: FormData): Promise<DeskState> {
  const me = await requireAdmin();
  const week = monday.safeParse(form.get("week_of"));
  if (!week.success) return { error: "Something went wrong with the week. Reload the page and try again." };
  // A browser sends a line break as two characters and counts it as one, so they are counted as one here too.
  const w = Object.fromEntries(FIELDS.map(([name]) => [name, String(form.get(name) ?? "").replace(/\r\n?/g, "\n").trim()])) as Record<Field, string>;
  const long = FIELDS.find(([name, , max]) => w[name].length > max);
  if (long) return { error: `${long[1]} is longer than it can be (${w[long[0]].length} characters, and ${long[2]} fit). Shorten it a little and save again.` };
  if (!w.question) return { error: "Write the question for the Table first." };
  if (!w.title || !w.note) return { error: "A week needs a title and a note." };
  await sql`
    insert into weekly_questions (week_of, body, title, note, one_thing, line, session, edited_at, updated_at)
    values (${week.data}, ${w.question}, ${w.title}, ${w.note}, ${w.one_thing || null}, ${w.line || null}, ${w.session || null}, now(), now())
    on conflict (week_of) do update set
      body = excluded.body, title = excluded.title, note = excluded.note, one_thing = excluded.one_thing, line = excluded.line,
      session = excluded.session, edited_at = now(), updated_at = now()`;
  revalidatePath("/", "layout");
  const current = weekOf(now(), me.time_zone);
  const when = week.data === current ? "It is on Welcome and at the Table now." : week.data > current ? `It shows from Monday, ${formatIsoDay(week.data)}, at 6 a.m.` : "It is under Past weeks.";
  return { ok: true, message: `Saved. ${when}` };
}

/** Trade the words of two weeks: title, note, one thing, question and line. Each week keeps its date, its month and its gathering. */
export async function swapWeeks(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const a = monday.safeParse(form.get("a"));
  const b = monday.safeParse(form.get("b"));
  if (!a.success || !b.success) return { error: "Choose two weeks." };
  if (a.data === b.data) return { error: "Choose two different weeks." };
  type Words = { week_of: string; body: string; title: string | null; note: string | null; one_thing: string | null; line: string | null };
  const done = await sql.begin(async (tx) => {
    const rows = await tx<Words[]>`
      select to_char(week_of, 'YYYY-MM-DD') as week_of, body, title, note, one_thing, line
      from weekly_questions where week_of in (${a.data}, ${b.data}) for update`;
    if (rows.length !== 2) return false;
    const [x, y] = rows;
    for (const [to, from] of [
      [x, y],
      [y, x],
    ] as const) {
      await tx`
        update weekly_questions set body = ${from.body}, title = ${from.title}, note = ${from.note}, one_thing = ${from.one_thing}, line = ${from.line},
          edited_at = now(), updated_at = now()
        where week_of = ${to.week_of}`;
    }
    return true;
  });
  if (!done) return { error: "One of those weeks has nothing in it yet." };
  revalidatePath("/", "layout");
  return { ok: true, message: `Swapped the weeks of ${formatIsoDay(a.data)} and ${formatIsoDay(b.data)}.` };
}

/**
 * Load the year's file from Leah's Desk: the same sheet the deploy reads, one row for each Monday.
 * It follows the same rules, so a week Leah changed by hand and a question she posted herself both stay.
 */
export async function loadWeeklyFile(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose the file first." };
  if (file.size > 2_000_000) return { error: "That file is larger than a year of notes should be. Save the sheet as CSV and try again." };
  const text = readSheetBytes(new Uint8Array(await file.arrayBuffer()));
  const { weeks, problems } = parseWeeklyFile(text);
  if (!weeks.length) {
    return {
      error: problems.length
        ? `Nothing could be read from that file. ${problems.slice(0, 3).join(" ")}`
        : "Nothing could be read from that file. It needs the sheet's first row (week_of, title, note_from_leah, table_question and the rest), saved as CSV.",
    };
  }
  const result = await importWeeklyNotes(sql, text, { from: "desk" });
  if (!result) return { ok: true, message: "This file is already loaded. Nothing changed." };
  revalidatePath("/", "layout");
  // Counts and dates only, the same line the deploy writes.
  return { ok: true, message: describeWeeklyImport(result).replace(/^Weekly notes: /, "Loaded: ") + (problems.length ? ` ${problems.slice(0, 3).join(" ")}` : "") };
}
