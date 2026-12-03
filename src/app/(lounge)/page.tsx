import Link from "next/link";
import { requireMember, canWrite } from "@/lib/auth";
import { mainCalendarLinks } from "@/lib/calendar-links";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";
import { getMonths, getSetting, joinLinkFor, nextSession } from "@/lib/data/program-data";
import { MONTH_NAMES, ONE_THINGS, PROGRAM_NAME, SEASON_NAMES, seasonOf } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { formatDayLong, formatMonthDay, formatTimeRange, now, programMonth, timeAgo, zonedParts } from "@/lib/time";
import { CalendarButton } from "@/components/CalendarButton";
import { OneThing } from "@/components/OneThing";
import { QuietWeek } from "@/components/QuietWeek";
import { YearStrip } from "@/components/YearStrip";
import { FirstVisitGuide } from "./FirstVisitGuide";
import { JoinButton } from "./JoinButton";

export default async function WelcomePage() {
  const me = await requireMember();
  const tz = me.time_zone;
  const today = now();
  const month = programMonth(today, tz);
  const months = await getMonths();
  const thisMonth = months.find((m) => m.month === month)!;
  const next = await nextSession(today);
  const joinLink = next ? await joinLinkFor(next) : null;
  const firstVisit = me.last_seen_at === null;

  const [settings] = await sql<{ quiet_until: Date | null }[]>`select quiet_until from notification_settings where member_id = ${me.id}`;
  const quietUntil = settings?.quiet_until && settings.quiet_until > today ? settings.quiet_until : null;

  // Leah's welcome note shows on her first visit and until her first session.
  const firstSession = months.find((m) => m.session_at.getTime() + m.session_minutes * 60_000 > me.joined_at.getTime());
  const beforeFirstSession = firstSession ? today.getTime() < firstSession.session_at.getTime() + firstSession.session_minutes * 60_000 : false;
  const welcomeNote = firstVisit || beforeFirstSession ? await getSetting<string>("welcome_note", "") : "";

  const [blueprint] = await sql<{ pdf_path: string | null }[]>`select pdf_path from blueprints where member_id = ${me.id}`;
  const bpUrl = blueprint?.pdf_path ? await signedUrl(blueprint.pdf_path) : null;
  const firstPage = thisMonth.blueprint_pages[0]?.page;

  const [one] = await sql<{ choice: string }[]>`select choice from one_things where member_id = ${me.id} and month = ${month}`;

  // Three small tiles
  const [latestPost] = await sql<{ first_name: string; body: string; anonymous: boolean; created_at: Date; replies: number; room: string }[]>`
    select m.first_name, p.body, p.anonymous, p.created_at, p.room,
           (select count(*)::int from replies r where r.post_id = p.id and not r.hidden) as replies
    from posts p join members m on m.id = p.member_id
    where not p.hidden and p.room <> 'heart'
    order by p.created_at desc limit 1`;
  const [latestVision] = await sql<{ first_name: string }[]>`
    select m.first_name from wall_items w join members m on m.id = w.member_id
    where w.kind = 'vision' and not w.hidden order by w.created_at desc limit 1`;
  const [{ gratitudes }] = await sql<{ gratitudes: number }[]>`
    select count(*)::int as gratitudes from wall_items where kind = 'gratitude' and not hidden and created_at > ${new Date(today.getTime() - 7 * 86_400_000)}`;
  const birthdays = await sql<{ first_name: string; birthday_day: number }[]>`
    select m.first_name, p.birthday_day from profiles p join members m on m.id = p.member_id
    where p.birthday_month = ${zonedParts(today, tz).month} and m.status in ('active', 'invited') and m.role = 'member'
    order by p.birthday_day`;

  const nowParts = zonedParts(today, tz);
  const monthName = MONTH_NAMES[month - 1];
  const choices = ONE_THINGS.map((c) => (c.key === "book" ? { ...c, line: thisMonth.book ?? "This month's book" } : { ...c }));

  return (
    <div className="stack">
      <div className="topline">
        <p className="label" style={{ margin: 0 }}>
          {monthName} · {SEASON_NAMES[seasonOf(month) - 1]} · {thisMonth.theme === PROGRAM_NAME ? "Identity" : thisMonth.theme}
        </p>
        <QuietWeek quietUntilText={quietUntil ? formatDayLong(quietUntil, tz) : null} />
      </div>

      <header className="page-head" style={{ margin: 0 }}>
        <h1 className="page-title">
          {firstVisit ? "Welcome" : "Welcome back"}, {me.first_name}.
        </h1>
        <p className="page-lede">
          {thisMonth.one_line} Here&apos;s what&apos;s waiting for you this month. Nothing here is due. Take what you need and leave the rest.
        </p>
      </header>

      {welcomeNote && (
        <section className="card card--blush" aria-labelledby="welcome-note">
          <p className="label" id="welcome-note">
            A welcome from Leah
          </p>
          {welcomeNote.split(/\n\n+/).map((p, i) => (
            <p key={i} className={i === 0 ? "card-title" : undefined} style={i === 0 ? { marginBottom: 12 } : undefined}>
              {p}
            </p>
          ))}
          <p className="quote">Leah</p>
        </section>
      )}

      {!me.guide_dismissed && <FirstVisitGuide calendarLinks={mainCalendarLinks(me.calendar_token)} />}

      <div className="grid grid-wide">
        <section className="card card--navy" aria-labelledby="next-gathering">
          <p className="label" id="next-gathering">
            Next gathering
          </p>
          {next ? (
            <div className="stack-sm">
              <h2 className="card-title">{formatDayLong(next.session_at, tz)}</h2>
              <p className="meta">
                {formatTimeRange(next.session_at, next.session_minutes, tz)} · {next.theme_title}
              </p>
              <div className="row" style={{ marginTop: 6, alignItems: "flex-start" }}>
                <JoinButton startsAt={next.session_at.toISOString()} minutes={next.session_minutes} link={joinLink} />
                <CalendarButton links={mainCalendarLinks(me.calendar_token)} label="Add to my calendar" />
              </div>
            </div>
          ) : (
            <p>Our year together is complete. Thank you for every Friday.</p>
          )}
        </section>

        <section className="card" aria-labelledby="this-month-bp">
          <p className="label" id="this-month-bp">
            This month in your Blueprint
          </p>
          <h2 className="card-title">{thisMonth.theme === PROGRAM_NAME ? "Identity" : thisMonth.theme}</h2>
          <p style={{ marginTop: 8 }}>
            {thisMonth.blueprint_pages.length === 1 ? "One page: " : `${numberWord(thisMonth.blueprint_pages.length)} pages: `}
            {thisMonth.blueprint_pages.map((p) => p.title).join(", ")}.
          </p>
          {bpUrl && firstPage ? (
            <a className="btn btn--primary" href={`${bpUrl}#page=${firstPage}`} target="_blank" rel="noopener noreferrer">
              Open my {monthName} pages
            </a>
          ) : (
            <p className="small">Your Blueprint is being prepared just for you. We&apos;ll email you the moment it&apos;s ready.</p>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="one-thing">
        <p className="label" id="one-thing">
          Your one thing this month
        </p>
        <OneThing choices={choices} chosen={one?.choice ?? null} readOnly={!canWrite(me)} />
      </section>

      {thisMonth.leah_note && (
        <section className="card card--navy" aria-labelledby="leah-note">
          <div className="row" style={{ alignItems: "flex-start", gap: 16, flexWrap: "nowrap" }}>
            <span className="avatar avatar--gold" aria-hidden="true">
              LR
            </span>
            <div>
              <p className="label" id="leah-note">
                A note from Leah
              </p>
              <p className="quote">{thisMonth.leah_note}</p>
            </div>
          </div>
        </section>
      )}

      {me.level === "concierge" && (
        <section className="card" aria-labelledby="private-sessions">
          <p className="label" id="private-sessions">
            My private sessions
          </p>
          <p>Your Concierge Year includes time with Leah, just you. Reach out whenever you&apos;d like to set one up.</p>
          <a className="btn" href={`mailto:${env.emailReplyTo ?? ""}?subject=Private%20session`}>
            Ask Leah for a time
          </a>
        </section>
      )}

      <div className="grid grid-3">
        <section className="card" aria-labelledby="tile-table">
          <p className="label" id="tile-table">
            New at the Table
          </p>
          {latestPost ? (
            <>
              <p>
                {latestPost.anonymous ? "Someone" : latestPost.first_name} {latestPost.room === "ask" ? "asked" : "shared"}: &ldquo;{clip(latestPost.body, 110)}&rdquo;
              </p>
              <p className="meta">
                {latestPost.replies === 1 ? "1 reply" : `${latestPost.replies} replies`} · {timeAgo(latestPost.created_at, today, tz)}
              </p>
            </>
          ) : (
            <p className="empty">Nothing here yet. Be the first to pull up a chair.</p>
          )}
          <Link className="btn btn--small" href="/table">
            Go to the Table
          </Link>
        </section>
        <section className="card" aria-labelledby="tile-wall">
          <p className="label" id="tile-wall">
            On the Celebration Wall
          </p>
          {latestVision || gratitudes ? (
            <p>
              {latestVision ? `${latestVision.first_name} shared her vision board` : "The Wall is filling up"}
              {gratitudes ? `, and ${gratitudes === 1 ? "1 gratitude was" : `${gratitudes} gratitudes were`} added this week.` : "."}
            </p>
          ) : (
            <p className="empty">Nothing here yet. Be the first to share a win.</p>
          )}
          <Link className="btn btn--small" href="/wall">
            See the Celebration Wall
          </Link>
        </section>
        <section className="card" aria-labelledby="tile-bday">
          <p className="label" id="tile-bday">
            Birthdays this month
          </p>
          {birthdays.length ? (
            <p>
              {birthdays
                .map((b) => `${b.first_name} on ${MONTH_NAMES[nowParts.month - 1]} ${b.birthday_day}`)
                .join(birthdays.length === 2 ? " and " : ", ")}
            </p>
          ) : (
            <p className="empty">No birthdays this month that we know of.</p>
          )}
          {birthdays.length > 0 && (
            <Link className="btn btn--small" href="/meet">
              Send a birthday note
            </Link>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="year-view">
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div>
            <p className="label" id="year-view">
              Your year at a glance
            </p>
            <p className="small" style={{ margin: 0 }}>
              Every session is a Friday, {formatTimeRange(months[0].session_at, 90, tz).replace(/^Noon/, "noon")}. Full day together on{" "}
              {formatMonthDay(new Date("2027-09-23T16:00:00Z"), tz)} at Pier Sixty-Six.
            </p>
          </div>
          <CalendarButton links={mainCalendarLinks(me.calendar_token)} />
        </div>
        <YearStrip months={months} current={month} tz={tz} showBooks />
      </section>
    </div>
  );
}

function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n).replace(/\s+\S*$/, "")}…` : one;
}

function numberWord(n: number) {
  return ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"][n] ?? String(n);
}
