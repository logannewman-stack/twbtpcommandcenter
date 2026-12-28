import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getMonths } from "@/lib/data/program-data";
import { allWeeks, hasNote, type WeekRow } from "@/lib/data/weekly";
import { MONTH_NAMES, PROGRAM_YEAR } from "@/lib/program";
import { formatDayLong, formatIsoDay, now, weekOf } from "@/lib/time";
import { sessionInWeek, weekLabel, weekMonth } from "@/lib/weekly";
import { loadWeeklyFile, saveWeek, swapWeeks } from "@/app/actions/weeks";
import { Icon } from "@/components/Icons";
import { DeskForm } from "../DeskForm";

export const metadata: Metadata = { title: "This Week from Leah" };

const blank = (week_of: string): WeekRow => ({
  week_of,
  body: "",
  title: null,
  note: null,
  one_thing: null,
  line: null,
  session: null,
  month: null,
  theme: null,
  season: null,
  book: null,
  blueprint_pages: null,
  edited_at: null,
  question_edited_at: null,
});

/** The whole year of weekly notes, for Leah and her team: change any week, or swap two. */
export default async function DeskWeeksPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const me = await requireAdmin();
  const tz = me.time_zone;
  const current = weekOf(now(), tz);
  // Coming back from a look at one week: that week is open, ready to change.
  const { open: asked } = await searchParams;
  const kept = await allWeeks();
  const months = await getMonths();
  // The week she is in always has a place to write, even before her file is loaded.
  const weeks = kept.some((w) => w.week_of === current) ? kept : [...kept, blank(current)].sort((a, b) => a.week_of.localeCompare(b.week_of));
  const written = kept.filter((w) => hasNote(w));
  const thisWeek = written.find((w) => w.week_of === current);
  const heading = (w: WeekRow) => {
    const year = Number(w.week_of.slice(0, 4));
    return `${MONTH_NAMES[weekMonth(w) - 1]}${year === PROGRAM_YEAR ? "" : ` ${year}`}`;
  };

  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/desk" className="back-link">
          <Icon name="arrow" className="flip" /> Leah&apos;s Desk
        </Link>
        <p className="label" style={{ marginTop: 6 }}>
          This Week from Leah
        </p>
        <h1 className="page-title">A note for every Monday.</h1>
        <p className="page-lede">
          Each note arrives on its own, Monday at 6 a.m. in every woman&apos;s own time zone: the card on Welcome, and the question at the Table. Change any week
          here, and open one to see it just as she will. She only ever sees this week and the ones before it.
        </p>
        <p className="small" style={{ marginTop: 12 }}>
          {written.length
            ? `${written.length === 1 ? "One week is" : `${written.length} weeks are`} written, ${formatIsoDay(written[0].week_of)} through ${formatIsoDay(written[written.length - 1].week_of)}. ${
                thisWeek ? `This week: ${thisWeek.title}.` : current < written[0].week_of ? `The first one arrives Monday, ${formatIsoDay(written[0].week_of)}.` : "Nothing is written for this week."
              }`
            : "No weekly notes are written yet. Write this week's below, and the rest will show here once the year's file is loaded."}
        </p>
      </header>

      {written.length > 1 && (
        <details className="card disclosure">
          <summary style={{ minHeight: 44 }}>
            <span className="card-title" style={{ fontSize: 24, display: "block" }}>
              Swap two weeks
            </span>
            <span className="small">The words trade places. Each week keeps its date, its month and its gathering.</span>
          </summary>
          <div style={{ marginTop: 16 }}>
            <DeskForm action={swapWeeks} submit="Swap them">
              <div className="grid grid-2">
                <label className="field">
                  <span>This week</span>
                  <select name="a" required defaultValue={thisWeek?.week_of ?? ""}>
                    <option value="" disabled>
                      Choose a week
                    </option>
                    {written.map((w) => (
                      <option key={w.week_of} value={w.week_of}>
                        {formatIsoDay(w.week_of)} · {w.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>And this one</span>
                  <select name="b" required defaultValue="">
                    <option value="" disabled>
                      Choose a week
                    </option>
                    {written.map((w) => (
                      <option key={w.week_of} value={w.week_of}>
                        {formatIsoDay(w.week_of)} · {w.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </DeskForm>
          </div>
        </details>
      )}

      <details className="card disclosure">
        <summary style={{ minHeight: 44 }}>
          <span className="card-title" style={{ fontSize: 24, display: "block" }}>
            Load the year&apos;s file
          </span>
          <span className="small">The sheet with one row for each Monday, saved as CSV. A week you changed here stays as you have it.</span>
        </summary>
        <div style={{ marginTop: 16 }}>
          <DeskForm action={loadWeeklyFile} submit="Load the file" clearOnSave>
            <label className="field">
              <span>The file</span>
              <small>
                Its first row names the columns: week_of, month, theme, season, title, note_from_leah, one_thing, table_question, line, session, book_club_book,
                blueprint_pages.
              </small>
              <input type="file" name="file" accept=".csv,.tsv,.txt,text/csv,text/plain" required />
            </label>
          </DeskForm>
        </div>
      </details>

      {weeks.map((w, i) => {
        const session = sessionInWeek(months, w.week_of);
        const newMonth = i === 0 || heading(weeks[i - 1]) !== heading(w);
        const isCurrent = w.week_of === current;
        return (
          <div key={w.week_of} className="stack" id={`week-${w.week_of}`} style={{ scrollMarginTop: 20 }}>
            {newMonth && <h2 className="weeks-month">{heading(w)}</h2>}
            <details className="card disclosure" open={isCurrent || w.week_of === asked}>
              <summary style={{ minHeight: 44 }}>
                <span className="small week-desk-when">
                  Week of {formatIsoDay(w.week_of)}
                  {isCurrent && <span className="tag tag--gold">This week</span>}
                  {session && <span className="tag">Session {formatDayLong(session.session_at, tz)}</span>}
                  {w.edited_at ? <span className="tag">Changed by hand</span> : w.question_edited_at && <span className="tag">Your own question</span>}
                </span>
                <span className="card-title" style={{ fontSize: 24, display: "block" }}>
                  {w.title || "Nothing written yet"}
                </span>
                {hasNote(w) && <span className="small">{weekLabel(w, months.find((m) => m.month === weekMonth(w))?.theme)}</span>}
              </summary>
              <div style={{ marginTop: 16 }}>
                {hasNote(w) && (
                  <Link className="week-desk-see" href={`/desk/weeks/${w.week_of}`}>
                    <Icon name="eye" />
                    See this week as she will
                  </Link>
                )}
                {/* After a swap or a newly loaded file, each form shows what is saved. After her own save it stays as she left it. */}
                <DeskForm
                  action={saveWeek}
                  submit="Save this week"
                  saved={{ title: w.title ?? "", note: w.note ?? "", one_thing: w.one_thing ?? "", question: w.body, line: w.line ?? "", session: w.session ?? "" }}
                >
                  <input type="hidden" name="week_of" value={w.week_of} />
                  <label className="field">
                    <span>Title</span>
                    <input type="text" name="title" maxLength={120} required defaultValue={w.title ?? ""} />
                  </label>
                  <label className="field">
                    <span>Your note</span>
                    <small>Leave an empty line between paragraphs.</small>
                    <textarea name="note" rows={7} maxLength={2400} required defaultValue={w.note ?? ""} />
                  </label>
                  <label className="field">
                    <span>One thing</span>
                    <small>Shows under the label One thing, if you&apos;d like. Leave empty to leave it off.</small>
                    <textarea name="one_thing" rows={2} maxLength={400} defaultValue={w.one_thing ?? ""} />
                  </label>
                  <label className="field">
                    <span>Question for the Table</span>
                    <small>Pinned at the Table as This week&apos;s question from Leah, and in Friday&apos;s summary.</small>
                    <textarea name="question" rows={2} maxLength={300} required defaultValue={w.body} />
                  </label>
                  <label className="field">
                    <span>Your line</span>
                    <small>The line at the foot of the card, and in Friday&apos;s summary.</small>
                    <input type="text" name="line" maxLength={240} defaultValue={w.line ?? ""} />
                  </label>
                  <label className="field">
                    <span>Another gathering this week</span>
                    <small>
                      {session
                        ? `The session on ${formatDayLong(session.session_at, tz)} shows on its own, from the calendar, with the Join button. Use this only for something else.`
                        : "Only for something that is not one of the twelve sessions, like our day at Pier Sixty-Six. Leave empty otherwise."}
                    </small>
                    <input type="text" name="session" maxLength={200} defaultValue={w.session ?? ""} />
                  </label>
                </DeskForm>
              </div>
            </details>
          </div>
        );
      })}
    </div>
  );
}
