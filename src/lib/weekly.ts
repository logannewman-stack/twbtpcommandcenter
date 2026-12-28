// This Week from Leah: one short note for each Monday of the year, with the question of the week.
// Everything here is plain logic with no database, shared by the Welcome card, Leah's Desk, the
// loader that runs at deploy and the tests. Leah's own words are never in this repo: they come in
// from her file (see setup/weekly-import.ts).
import { MONTH_NAMES, PROGRAM_NAME, PROGRAM_TZ, SEASON_NAMES, WORKSHOP, seasonOf } from "./program";
import { addDays, zonedParts } from "./time";

/** One week as it reads in Leah's file. */
export type WeekWords = {
  /** The Monday, YYYY-MM-DD. */
  weekOf: string;
  month: number;
  theme: string | null;
  season: string | null;
  title: string;
  note: string;
  oneThing: string | null;
  question: string;
  line: string | null;
  session: string | null;
  book: string | null;
  blueprintPages: string | null;
};

// Column names in her file, and a few plainer ones that mean the same.
const COLUMNS: Record<string, keyof WeekWords> = {
  week_of: "weekOf",
  week: "weekOf",
  month: "month",
  theme: "theme",
  season: "season",
  title: "title",
  note_from_leah: "note",
  note: "note",
  one_thing: "oneThing",
  table_question: "question",
  question: "question",
  line: "line",
  session: "session",
  book_club_book: "book",
  book: "book",
  blueprint_pages: "blueprintPages",
};

/**
 * The text of a file a spreadsheet saved. Most save as UTF-8. Excel's plain "CSV" is Windows 1252
 * and its "Unicode Text" is UTF-16, and read as UTF-8 those would turn every curly apostrophe into
 * a broken mark, so each is read as what it is.
 */
export function readSheetBytes(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Rows of cells from comma separated text, or from cells copied out of a sheet (tab separated). */
export function readCells(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const firstLine = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** A date cell as YYYY-MM-DD: 2027-01-04, or 1/4/2027 as a spreadsheet may save it. */
function readDay(cell: string): string | null {
  const s = cell.trim();
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (us) [y, m, d] = [Number(us[3]), Number(us[1]), Number(us[2])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export function isMonday(iso: string): boolean {
  return new Date(`${iso}T12:00:00Z`).getUTCDay() === 1;
}

function readMonth(cell: string, weekOf: string): number {
  const s = cell.trim().toLowerCase();
  const byName = MONTH_NAMES.findIndex((n) => s.length >= 3 && n.toLowerCase().startsWith(s));
  if (byName >= 0) return byName + 1;
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n;
  return Number(weekOf.slice(5, 7));
}

/**
 * Leah's file of weekly notes, one row a week. A row that can't be used (no Monday, no note, no
 * question, or a week that is already above it) is left out and described by its row number only,
 * never by its words.
 */
export function parseWeeklyFile(text: string): { weeks: WeekWords[]; problems: string[] } {
  const rows = readCells(text);
  const problems: string[] = [];
  if (!rows.length) return { weeks: [], problems: ["The file is empty."] };
  const header = rows[0].map((h) => COLUMNS[h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")] ?? null);
  for (const need of ["weekOf", "title", "note", "question"] as const) {
    if (!header.includes(need)) return { weeks: [], problems: [`The first row needs a column for ${need === "weekOf" ? "week_of" : need === "note" ? "note_from_leah" : need === "question" ? "table_question" : need}.`] };
  }
  const weeks: WeekWords[] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((cells, i) => {
    const n = i + 2; // as the row is numbered in a spreadsheet
    const get = (key: keyof WeekWords) => {
      const at = header.indexOf(key);
      return at >= 0 ? (cells[at] ?? "").trim() : "";
    };
    const weekOf = readDay(get("weekOf"));
    if (!weekOf) return void problems.push(`Row ${n}: week_of is not a date.`);
    if (!isMonday(weekOf)) return void problems.push(`Row ${n}: week_of is not a Monday.`);
    if (seen.has(weekOf)) return void problems.push(`Row ${n}: that week is already in the file.`);
    const title = get("title");
    const note = get("note");
    const question = get("question");
    if (!title || !note) return void problems.push(`Row ${n}: the title or the note is empty.`);
    if (!question) return void problems.push(`Row ${n}: the question is empty.`);
    seen.add(weekOf);
    weeks.push({
      weekOf,
      month: readMonth(get("month"), weekOf),
      theme: get("theme") || null,
      season: get("season") || null,
      title,
      note,
      oneThing: get("oneThing") || null,
      question,
      line: get("line") || null,
      session: get("session") || null,
      book: get("book") || null,
      blueprintPages: get("blueprintPages") || null,
    });
  });
  weeks.sort((a, b) => a.weekOf.localeCompare(b.weekOf));
  return { weeks, problems };
}

/** "Energy" from "Energy: Having Something Left for Yourself". January's theme is the program's own name, shown as Identity. */
export function shortTheme(theme: string): string {
  if (theme === PROGRAM_NAME) return "Identity";
  return theme.split(":")[0].trim();
}

/** The small label above a week's title: "January · Becoming Aware · Identity". */
export function weekLabel(w: { week_of: string; month: number | null; season: string | null; theme: string | null }, monthTheme?: string | null): string {
  const month = w.month ?? Number(w.week_of.slice(5, 7));
  const theme = w.theme ?? monthTheme ?? null;
  return [MONTH_NAMES[month - 1], w.season ?? SEASON_NAMES[seasonOf(month) - 1], theme ? shortTheme(theme) : null].filter(Boolean).join(" · ");
}

/** The program month a week belongs to: its own, or the month its Monday falls in. */
export function weekMonth(w: { week_of: string; month: number | null }): number {
  return w.month ?? Number(w.week_of.slice(5, 7));
}

/** The day (YYYY-MM-DD) a session falls on, in the program's own time zone. */
function sessionDay(at: Date): string {
  const p = zonedParts(at, PROGRAM_TZ);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** The one of the twelve sessions that falls in the week starting on `monday`, if any. */
export function sessionInWeek<T extends { session_at: Date }>(months: T[], monday: string): T | null {
  const sunday = addDays(monday, 6);
  return months.find((m) => sessionDay(m.session_at) >= monday && sessionDay(m.session_at) <= sunday) ?? null;
}

/** Is our day together at Pier Sixty-Six in the week starting on `monday`? */
export function workshopInWeek(monday: string): boolean {
  return WORKSHOP.date >= monday && WORKSHOP.date <= addDays(monday, 6);
}

/** A note of several paragraphs, as paragraphs. */
export function paragraphs(text: string): string[] {
  return text.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
}
