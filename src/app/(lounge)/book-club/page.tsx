import type { Metadata } from "next";
import { canWrite, requireMember } from "@/lib/auth";
import { bookClubCalendarLinks } from "@/lib/calendar-links";
import { sql } from "@/lib/db";
import { getMonths } from "@/lib/data/program-data";
import { MONTH_NAMES } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { now, programMonth } from "@/lib/time";
import { CalendarButton } from "@/components/CalendarButton";
import { CountMeIn, OneActionForm } from "./BookClubForms";

export const metadata: Metadata = { title: "Book Club" };

export default async function BookClubPage() {
  const me = await requireMember();
  const month = programMonth(now(), me.time_zone);
  const months = await getMonths();
  const m = months.find((x) => x.month === month)!;
  const [mine] = await sql<{ opted_in: boolean; one_action: string | null; told_someone: boolean; share_action: boolean }[]>`
    select opted_in, one_action, told_someone, share_action from book_club where member_id = ${me.id} and month = ${month}`;
  const [{ reading }] = await sql<{ reading: number }[]>`
    select count(*)::int as reading from book_club b join members mm on mm.id = b.member_id
    where b.month = ${month} and b.opted_in and mm.role = 'member'`;
  const board = await sql<{ first_name: string; one_action: string }[]>`
    select mm.first_name, b.one_action from book_club b join members mm on mm.id = b.member_id
    where b.month = ${month} and b.share_action and b.one_action is not null and b.one_action <> '' and not mm.status = 'paused'
    order by b.updated_at desc`;
  const [guide] = await sql<{ file_path: string | null }[]>`select file_path from library_items where slug = 'book-club'`;
  const guideUrl = guide?.file_path ? await signedUrl(guide.file_path) : null;
  const writable = canWrite(me);

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">The Becoming Book Club · Optional</p>
        <h1 className="page-title">One book. One action.</h1>
        <p className="page-lede">Read along if it fits your month. The point isn&apos;t finishing the book. It&apos;s taking one idea and using it.</p>
      </header>

      <div className="grid grid-wide">
        <section className="card card--navy" aria-labelledby="book">
          <p className="label">This month&apos;s book · {MONTH_NAMES[month - 1]}</p>
          <h2 className="card-title" id="book" style={{ fontSize: 34 }}>
            {m.book}
          </h2>
          {m.book_author && <p className="meta">{m.book_author}</p>}
          {m.bonus_book && <p style={{ marginTop: 10 }}>Bonus read if you want more: {m.bonus_book}</p>}
          <div className="row" style={{ marginTop: 14 }}>
            {guideUrl && (
              <a className="btn btn--primary" href={guideUrl} target="_blank" rel="noopener noreferrer">
                Companion guide and workbook
              </a>
            )}
          </div>
        </section>
        <section className="card stack-sm" aria-label="Reading along">
          <CountMeIn on={mine?.opted_in ?? false} readOnly={!writable} />
          <p className="small" style={{ margin: 0 }}>
            {reading === 1 ? "1 woman is reading along this month." : `${reading} women are reading along this month.`}
          </p>
          {mine?.opted_in ? (
            <>
              <p className="small" style={{ margin: 0 }}>
                Book Club has its own calendar: each month&apos;s book on the 1st and a gentle check in on the last Friday.
              </p>
              <CalendarButton links={bookClubCalendarLinks(me.calendar_token)} label="Add Book Club to my calendar" />
            </>
          ) : (
            <p className="small" style={{ margin: 0 }}>
              Say yes and Book Club gets its own calendar. Say no and your calendar stays light.
            </p>
          )}
        </section>
      </div>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="my-action">
          <p className="label" id="my-action">
            My one action from this book
          </p>
          <OneActionForm action={mine?.one_action ?? ""} told={mine?.told_someone ?? false} share={mine?.share_action ?? true} readOnly={!writable} />
          <p className="meta small" style={{ marginTop: 10 }}>
            Saying it out loud is what makes it stick. Share it on the action board or with your Becoming Buddy.
          </p>
        </section>
        <section className="card" aria-labelledby="board">
          <p className="label" id="board">
            The action board
          </p>
          {board.length ? (
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack-sm">
              {board.map((b, i) => (
                <li key={i}>
                  <strong style={{ color: "var(--navy)" }}>{b.first_name}:</strong> {b.one_action}
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Nothing here yet. Be the first to share your one action.</p>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="shelf">
        <p className="label" id="shelf">
          The 2027 shelf
        </p>
        <ol className="year-strip" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {months.map((x) => (
            <li key={x.month} className={`month-tile${x.month === month ? " month-tile--now" : ""}`}>
              <div className="m">{MONTH_NAMES[x.month - 1]}</div>
              <div className="t">{x.book}</div>
              {x.book_author && <div className="d">{x.book_author}</div>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
