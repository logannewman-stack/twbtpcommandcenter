import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getMonths, joinLinkFor } from "@/lib/data/program-data";
import { allWeeks, hasNote } from "@/lib/data/weekly";
import { formatIsoDay, now, weekOf } from "@/lib/time";
import { curly } from "@/lib/typeset";
import { isMonday, sessionInWeek, weekMonth } from "@/lib/weekly";
import { Icon } from "@/components/Icons";
import { ThisWeek } from "@/components/ThisWeek";
import { TableQuestion } from "@/components/table/TableQuestion";

export const metadata: Metadata = { title: "As she will see it" };

/**
 * One week exactly as each woman will find it: the card on Welcome, the question at the Table and
 * the line in Friday's email. For Leah and her team only, so a week can be read through before its
 * Monday comes. The women never reach this page, and never see a week still to come.
 */
export default async function WeekPreviewPage({ params }: { params: Promise<{ week: string }> }) {
  const me = await requireAdmin();
  const { week } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || !isMonday(week)) notFound();
  const written = (await allWeeks()).filter(hasNote);
  const i = written.findIndex((w) => w.week_of === week);
  if (i < 0) notFound();
  const w = written[i];
  const earlier = written[i - 1];
  const later = written[i + 1];

  const tz = me.time_zone;
  const current = weekOf(now(), tz);
  const months = await getMonths();
  const month = months.find((m) => m.month === weekMonth(w));
  const session = sessionInWeek(months, week);
  const joinLink = session ? await joinLinkFor(session) : null;
  const when =
    week > current
      ? `Each woman finds this on Welcome from Monday, ${formatIsoDay(week)}, at 6 a.m. her own time, and for the seven days after. Nobody sees it before then.`
      : week === current
        ? "This is on Welcome now, and its question is at the Table."
        : "This week has passed. Each woman can read it again under Past weeks.";
  const asides = [
    session ? "The gathering shows until it is over, with the Join button from 15 minutes before we begin." : null,
    session && !joinLink ? "This session has no join link yet. Add one in Leah's Desk under Set session dates and links, or set the recurring link." : null,
    w.blueprint_pages ? "In your Blueprint opens her own Blueprint at this month's pages." : null,
    w.book ? "Book Club this month shows only to the women who said yes to Book Club." : null,
    i > 0 ? "Past weeks opens every earlier note." : null,
  ].filter((a): a is string => Boolean(a));

  return (
    <div className="stack week-preview">
      <header className="page-head">
        <Link href={`/desk/weeks?open=${week}#week-${week}`} className="back-link">
          <Icon name="arrow" className="flip" /> This Week from Leah
        </Link>
        <p className="label" style={{ marginTop: 6 }}>
          As she will see it
        </p>
        <h1 className="page-title">Week of {formatIsoDay(week)}.</h1>
        <p className="page-lede">{when}</p>
        <nav className="week-preview-nav" aria-label="Other weeks">
          {earlier ? (
            <Link className="btn btn--quiet" href={`/desk/weeks/${earlier.week_of}`}>
              <Icon name="arrow" className="flip" />
              {formatIsoDay(earlier.week_of)}
            </Link>
          ) : (
            <span />
          )}
          <Link className="btn" href={`/desk/weeks?open=${week}#week-${week}`}>
            Change this week
          </Link>
          {later ? (
            <Link className="btn btn--quiet" href={`/desk/weeks/${later.week_of}`}>
              {formatIsoDay(later.week_of)}
              <Icon name="arrow" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </header>

      <section className="stack-sm" aria-labelledby="preview-welcome">
        <h2 className="weeks-month" id="preview-welcome">
          On Welcome
        </h2>
        <ThisWeek week={w} monthTheme={month?.theme} tz={tz} gathering={session} joinLink={joinLink} blueprintHref={null} bookClub earlierWeeks={i > 0} />
        {asides.length > 0 && (
          <ul className="week-preview-asides small">
            {asides.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="stack-sm" aria-labelledby="preview-table">
        <h2 className="weeks-month" id="preview-table">
          At the Table
        </h2>
        <TableQuestion question={w.body} where="page" />
      </section>

      {w.line && (
        <section className="stack-sm" aria-labelledby="preview-friday">
          <h2 className="weeks-month" id="preview-friday">
            In Friday&apos;s email
          </h2>
          <div className="card">
            <p className="label">This Week from Leah · {curly(w.title ?? "")}</p>
            <p className="quote" style={{ margin: 0 }}>
              {curly(w.line)}
            </p>
            <p className="small" style={{ margin: "12px 0 0" }}>
              Her line closes that Friday&apos;s summary, after the week&apos;s question.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
