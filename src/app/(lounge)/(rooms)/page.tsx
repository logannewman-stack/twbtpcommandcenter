import Link from "next/link";
import { requireMember, canWrite } from "@/lib/auth";
import { mainCalendarLinks } from "@/lib/calendar-links";
import { sql } from "@/lib/db";
import { getMonths, getSetting, joinLinkFor, nextSession } from "@/lib/data/program-data";
import { openTasks, roomUnread } from "@/lib/data/rooms";
import { hasNote, hasWeeksBefore, weekRow } from "@/lib/data/weekly";
import { MONTH_NAMES, ONE_THINGS, PROGRAM_NAME, SEASON_NAMES, seasonOf } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { formatDayLong, formatMonthDay, formatTimeRange, now, programMonth, timeAgo, weekOf, zonedParts } from "@/lib/time";
import { sessionInWeek, weekMonth } from "@/lib/weekly";
import { CalendarButton } from "@/components/CalendarButton";
import { CompassRose, Icon } from "@/components/Icons";
import { OneThing } from "@/components/OneThing";
import { QuietWeek } from "@/components/QuietWeek";
import { WeekCard } from "@/components/WeekCard";
import { YearStrip } from "@/components/YearStrip";
import { FirstVisitGuide } from "./FirstVisitGuide";
import { JoinButton } from "./JoinButton";
import { curly } from "@/lib/typeset";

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
  const calendarLinks = mainCalendarLinks(me.calendar_token);

  const [settings] = await sql<{ quiet_until: Date | null }[]>`select quiet_until from notification_settings where member_id = ${me.id}`;
  const quietUntil = settings?.quiet_until && settings.quiet_until > today ? settings.quiet_until : null;

  // Leah's welcome note shows on her first visit and until her first session.
  const firstSession = months.find((m) => m.session_at.getTime() + m.session_minutes * 60_000 > me.joined_at.getTime());
  const beforeFirstSession = firstSession ? today.getTime() < firstSession.session_at.getTime() + firstSession.session_minutes * 60_000 : false;
  const welcomeNote = firstVisit || beforeFirstSession ? await getSetting<string>("welcome_note", "") : "";

  // First steps check themselves off.
  const [profile] = await sql<{ started: boolean }[]>`
    select (coalesce(city, practice, candy, coffee_order, favorite_color, favorite_movie, song, perfect_saturday, vacation_spot,
                     surprising_fact, why_dentistry, hope_this_year, ask_me_about, love_language, recharge, enneagram) is not null
            or birthday_month is not null or kids_count is not null or years_in_dentistry is not null) as started
    from profiles where member_id = ${me.id}`;
  const done = { calendar: me.calendar_fetched_at !== null, profile: Boolean(profile?.started), library: me.library_seen_at !== null };
  const writable = canWrite(me);
  const showGuide = writable && !me.guide_dismissed && !(done.calendar && done.profile && done.library);

  const [blueprint] = await sql<{ pdf_path: string | null }[]>`select pdf_path from blueprints where member_id = ${me.id}`;
  const bpUrl = blueprint?.pdf_path ? await signedUrl(blueprint.pdf_path) : null;
  const firstPage = thisMonth.blueprint_pages[0]?.page;

  const [one] = await sql<{ choice: string }[]>`select choice from one_things where member_id = ${me.id} and month = ${month}`;

  // This Week from Leah: the note for the week she is in. It changes on Monday at 6 a.m. her time,
  // and a week still to come is never read here.
  const week = weekOf(today, tz);
  const found = await weekRow(week);
  const thisWeek = hasNote(found) ? found : null;
  const earlierWeeks = await hasWeeksBefore(week);
  const weekMonthRow = thisWeek ? (months.find((m) => m.month === weekMonth(thisWeek)) ?? thisMonth) : thisMonth;
  // On a session week the gathering shows under the note, from the calendar, until it is over.
  const gathering = thisWeek ? sessionInWeek(months, week) : null;
  const gatheringAhead = gathering && today.getTime() < gathering.session_at.getTime() + gathering.session_minutes * 60_000 ? gathering : null;
  const gatheringLink = gatheringAhead ? await joinLinkFor(gatheringAhead) : null;
  // The month's book is for the women who said "Count me in" (her latest answer, as her Book Club calendar reads it).
  const [bookClub] = thisWeek?.book ? await sql<{ opted_in: boolean }[]>`select opted_in from book_club where member_id = ${me.id} order by month desc limit 1` : [];
  const weekPage = weekMonthRow.blueprint_pages[0]?.page;

  // Her room with Leah: what's waiting for her there, if anything.
  const [roomTasks, roomNew] = await Promise.all([openTasks(me.id), roomUnread(me)]);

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
  const wallPhotos = await Promise.all(
    (
      await sql<{ id: string; photo_path: string }[]>`
        select id, photo_path from wall_items where photo_path is not null and not hidden order by created_at desc limit 3`
    ).map(async (w) => ({ id: w.id, url: await signedUrl(w.photo_path) })),
  );
  const [{ gratitudes }] = await sql<{ gratitudes: number }[]>`
    select count(*)::int as gratitudes from wall_items where kind = 'gratitude' and not hidden and created_at > ${new Date(today.getTime() - 7 * 86_400_000)}`;
  const birthdays = await sql<{ first_name: string; birthday_day: number }[]>`
    select m.first_name, p.birthday_day from profiles p join members m on m.id = p.member_id
    where p.birthday_month = ${zonedParts(today, tz).month} and m.status in ('active', 'invited') and m.role = 'member'
    order by p.birthday_day`;

  const nowParts = zonedParts(today, tz);
  const monthName = MONTH_NAMES[month - 1];
  const themeName = thisMonth.theme === PROGRAM_NAME ? "Identity" : thisMonth.theme;
  const choices = ONE_THINGS.map((c) => (c.key === "book" ? { ...c, line: thisMonth.book ?? "This month's book" } : { ...c }));

  // The most recent gathering with a replay, so she can watch it again.
  const replay = [...months]
    .reverse()
    .find((m) => m.replay_link && m.session_at.getTime() + m.session_minutes * 60_000 <= today.getTime());

  return (
    <div className="stack">
      <header className="welcome-head">
        <div className="topline">
          <p className="label" style={{ margin: 0 }}>
            {monthName} · {SEASON_NAMES[seasonOf(month) - 1]} · {themeName}
          </p>
          {writable && <QuietWeek quietUntilText={quietUntil ? new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(quietUntil) : null} />}
        </div>
        <h1 className="page-title">
          {firstVisit ? "Welcome" : "Welcome back"}, <em>{me.first_name}</em>.
        </h1>
        {/* On her first visit Leah's welcome note stands in for the month greeting, which would repeat it. */}
        {!welcomeNote && (
          <p className="page-lede">
            {thisMonth.one_line} Here&apos;s what&apos;s waiting for you this month. Nothing here is due. Take what you need and leave the rest.
          </p>
        )}
      </header>

      {welcomeNote && (
        <section className="card card--blush letter-card" aria-labelledby="welcome-note">
          <p className="label" id="welcome-note">
            A welcome from Leah
          </p>
          {welcomeNote.split(/\n\n+/).map((p, i) => (
            <p key={i} className={i === 0 ? "card-title" : undefined} style={i === 0 ? { marginBottom: 12 } : undefined}>
              {curly(p)}
            </p>
          ))}
          <p className="signature">Leah</p>
        </section>
      )}

      {thisWeek ? (
        <WeekCard
          week={thisWeek}
          name="This Week from Leah"
          id="this-week"
          monthTheme={weekMonthRow.theme}
          gathering={
            gatheringAhead ? (
              <div className="week-gathering">
                <p className="label">We gather this week</p>
                <p className="week-gathering-when">
                  {formatDayLong(gatheringAhead.session_at, tz)}, {formatTimeRange(gatheringAhead.session_at, gatheringAhead.session_minutes, tz).replace(/^Noon/, "noon")}
                </p>
                <JoinButton startsAt={gatheringAhead.session_at.toISOString()} minutes={gatheringAhead.session_minutes} link={gatheringLink} />
              </div>
            ) : thisWeek.session ? (
              <div className="week-gathering">
                <p className="label">Also this week</p>
                <p className="week-gathering-when">{curly(thisWeek.session)}</p>
              </div>
            ) : null
          }
        >
          <ul className="week-links">
            {thisWeek.blueprint_pages && (
              <li>
                {bpUrl && weekPage ? (
                  <a href={`${bpUrl}#page=${weekPage}`} target="_blank" rel="noopener noreferrer">
                    <Icon name="blueprint" />
                    <span>
                      <strong>In your Blueprint</strong>
                      {curly(thisWeek.blueprint_pages)}
                    </span>
                  </a>
                ) : (
                  <Link href="/blueprint">
                    <Icon name="blueprint" />
                    <span>
                      <strong>In your Blueprint</strong>
                      {curly(thisWeek.blueprint_pages)}
                    </span>
                  </Link>
                )}
              </li>
            )}
            {thisWeek.book && bookClub?.opted_in && (
              <li>
                <Link href="/book-club">
                  <Icon name="book" />
                  <span>
                    <strong>Book Club this month</strong>
                    {curly(thisWeek.book)}
                  </span>
                </Link>
              </li>
            )}
            {earlierWeeks && (
              <li>
                <Link href="/weeks">
                  <Icon name="year" />
                  <span>
                    <strong>Past weeks</strong>
                    Read an earlier note again
                  </span>
                </Link>
              </li>
            )}
          </ul>
        </WeekCard>
      ) : earlierWeeks ? (
        <section className="card week-card week-card--between" aria-labelledby="this-week">
          <div>
            <p className="label week-name" id="this-week">
              This Week from Leah
            </p>
            <p style={{ margin: 0 }}>No new note this week. Every earlier one is still here.</p>
          </div>
          <Link className="btn" href="/weeks">
            <Icon name="year" />
            Past weeks
          </Link>
        </section>
      ) : null}

      <div className="grid grid-wide">
        <section className="card card--navy gathering" aria-labelledby="next-gathering">
          <CompassRose />
          {next ? (
            <>
              <div className="row-between">
                <p className="label" id="next-gathering" style={{ margin: 0 }}>
                  Next gathering
                </p>
                <Countdown at={next.session_at} minutes={next.session_minutes} today={today} tz={tz} />
              </div>
              <h2 className="gathering-date">
                <span>{new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(next.session_at)}</span>
                {formatMonthDay(next.session_at, tz)}
              </h2>
              <p className="gathering-meta">
                <Icon name="clock" />
                {formatTimeRange(next.session_at, next.session_minutes, tz)}
              </p>
              <p className="gathering-theme">{next.theme_title}</p>
              <div className="gathering-actions">
                <JoinButton startsAt={next.session_at.toISOString()} minutes={next.session_minutes} link={joinLink} />
                <div className="row" style={{ gap: "10px 18px", alignItems: "flex-start" }}>
                  <CalendarButton links={calendarLinks} label="Add to my calendar" />
                  {replay && (
                    <a className="replay-link" href={replay.replay_link!} target="_blank" rel="noopener noreferrer">
                      <Icon name="play" />
                      Watch {MONTH_NAMES[replay.month - 1]} again
                    </a>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="label" id="next-gathering">
                Our year together
              </p>
              <h2 className="gathering-date">
                <span>Complete</span>Thank you for every Friday.
              </h2>
            </>
          )}
        </section>

        <section className="card flex-col" aria-labelledby="this-month-bp">
          <p className="label" id="this-month-bp">
            This month in your Blueprint
          </p>
          <h2 className="card-title">{themeName}</h2>
          <ul className="bp-pages">
            {thisMonth.blueprint_pages.map((p) => (
              <li key={`${p.page}-${p.title}`}>
                <span>{p.title}</span>
                <span className="pg">page {p.page}</span>
              </li>
            ))}
          </ul>
          <div className="push">
            {bpUrl && firstPage ? (
              <a className="btn btn--primary btn--block" href={`${bpUrl}#page=${firstPage}`} target="_blank" rel="noopener noreferrer">
                Open my {monthName} pages
                <Icon name="arrow" className="arrow" />
              </a>
            ) : (
              <p className="small soft-note">
                <Icon name="spark" />
                Your Blueprint is being prepared just for you. We&apos;ll email you the moment it&apos;s ready.
              </p>
            )}
          </div>
        </section>
      </div>

      {showGuide && <FirstVisitGuide calendarLinks={calendarLinks} done={done} />}

      {(roomTasks.length > 0 || roomNew > 0) && (
        <section className="card room-welcome" aria-labelledby="room-welcome">
          <div>
            <p className="label" id="room-welcome">
              My Room
            </p>
            <h2 className="card-title">
              {roomTasks.length ? (roomTasks.length === 1 ? "One thing from Leah to work on." : `${roomTasks.length} things from Leah to work on.`) : "Leah added something to your room."}
            </h2>
            {roomTasks.length > 0 && (
              <ul className="room-welcome-list">
                {roomTasks.slice(0, 5).map((t) => (
                  <li key={t.id}>{t.title}</li>
                ))}
                {roomTasks.length > 5 && <li className="meta">and {roomTasks.length - 5} more</li>}
              </ul>
            )}
          </div>
          <Link className="btn btn--primary" href="/room">
            <Icon name="room" />
            Open my room
          </Link>
        </section>
      )}

      <section className="card" aria-labelledby="one-thing">
        <div className="section-head" style={{ marginBottom: 16 }}>
          <div>
            <p className="label" id="one-thing" style={{ marginBottom: 6 }}>
              Your one thing this month
            </p>
            <p className="small" style={{ margin: 0 }}>
              Choose a single practice for {monthName}. Change your mind anytime.
            </p>
          </div>
        </div>
        <OneThing choices={choices} chosen={one?.choice ?? null} readOnly={!writable} />
      </section>

      {thisMonth.leah_note && (
        <section className="card note-from-leah" aria-labelledby="leah-note">
          <span className="avatar avatar--gold avatar--lg" aria-hidden="true">
            LR
          </span>
          <div>
            <p className="label" id="leah-note">
              A note from Leah for {monthName}
            </p>
            <p className="quote">{curly(thisMonth.leah_note)}</p>
            <p className="signature">Leah</p>
          </div>
        </section>
      )}

      {me.level === "concierge" && (
        <section className="card card--gold concierge-card" aria-labelledby="private-sessions">
          <div>
            <p className="label" id="private-sessions">
              Your Concierge Year
            </p>
            <h2 className="card-title">A private line, just to Leah.</h2>
            <p style={{ margin: "8px 0 0" }}>Write anytime, about anything. Ask for a private session there too, and she&apos;ll find a time with you.</p>
          </div>
          <Link className="btn btn--primary" href="/private">
            <Icon name="letter" />
            Write to Leah
          </Link>
        </section>
      )}

      <div className="grid grid-3">
        <Link className="card card--link flex-col tile" href="/table" aria-labelledby="tile-table">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="table" />
          </span>
          <p className="label" id="tile-table">
            New at the Table
          </p>
          {latestPost ? (
            <>
              <p className="tile-quote">&ldquo;{curly(clip(latestPost.body, 110))}&rdquo;</p>
              <p className="meta">
                {latestPost.anonymous ? "Someone" : latestPost.first_name} {latestPost.room === "ask" ? "asked" : "shared"} · {latestPost.replies === 1 ? "1 reply" : `${latestPost.replies} replies`} ·{" "}
                {timeAgo(latestPost.created_at, today, tz)}
              </p>
            </>
          ) : (
            <p className="empty">Nothing here yet. Be the first to pull up a chair.</p>
          )}
          <span className="tile-go push">
            Go to the Table <Icon name="arrow" />
          </span>
        </Link>
        <Link className="card card--link flex-col tile" href="/wall" aria-labelledby="tile-wall">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="wall" />
          </span>
          <p className="label" id="tile-wall">
            On the Celebration Wall
          </p>
          {wallPhotos.length > 0 && (
            <div className="tile-photos" aria-hidden="true">
              {wallPhotos.map((w) =>
                w.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={w.id} src={w.url} alt="" loading="lazy" />
                ) : null,
              )}
            </div>
          )}
          {latestVision || gratitudes ? (
            <p>
              {latestVision ? `${latestVision.first_name} shared her vision board` : "The Wall is filling up"}
              {gratitudes ? `, and ${gratitudes === 1 ? "1 gratitude was" : `${gratitudes} gratitudes were`} added this week.` : "."}
            </p>
          ) : (
            <p className="empty">Nothing here yet. Be the first to share a win.</p>
          )}
          <span className="tile-go push">
            See the Celebration Wall <Icon name="arrow" />
          </span>
        </Link>
        {birthdays.length > 0 ? (
          <Link className="card card--link flex-col tile" href="/meet" aria-labelledby="tile-bday">
            <span className="tile-icon" aria-hidden="true">
              <Icon name="spark" />
            </span>
            <p className="label" id="tile-bday">
              Birthdays this month
            </p>
            <ul className="bday-list">
              {birthdays.map((b) => (
                <li key={`${b.first_name}-${b.birthday_day}`}>
                  <span className="bday-day">{b.birthday_day}</span>
                  {b.first_name}
                </li>
              ))}
            </ul>
            <span className="tile-go push">
              Send a birthday note <Icon name="arrow" />
            </span>
          </Link>
        ) : (
          <section className="card flex-col tile" aria-labelledby="tile-bday">
            <span className="tile-icon" aria-hidden="true">
              <Icon name="spark" />
            </span>
            <p className="label" id="tile-bday">
              Birthdays this month
            </p>
            <p className="empty">No {MONTH_NAMES[nowParts.month - 1]} birthdays that we know of.</p>
          </section>
        )}
      </div>

      <section className="card" aria-labelledby="year-view">
        <div className="section-head">
          <div>
            <p className="label" id="year-view" style={{ marginBottom: 6 }}>
              Your year at a glance
            </p>
            <p className="small" style={{ margin: 0, maxWidth: "56ch" }}>
              Every session is a Friday, {formatTimeRange(months[0].session_at, 90, tz).replace(/^Noon/, "noon")}. Our full day together is{" "}
              {formatMonthDay(new Date("2027-09-23T16:00:00Z"), tz)} at Pier Sixty-Six.
            </p>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <CalendarButton links={calendarLinks} />
            <Link className="btn btn--quiet" href="/year">
              <Icon name="year" />
              My year so far
            </Link>
          </div>
        </div>
        <YearStrip months={months} current={month} tz={tz} showBooks today={today} />
      </section>
    </div>
  );
}

/** "Today", "Tomorrow", "In 9 days", or "Happening now". */
function Countdown({ at, minutes, today, tz }: { at: Date; minutes: number; today: Date; tz: string }) {
  const startMs = at.getTime();
  const t = today.getTime();
  if (t >= startMs - 15 * 60_000 && t <= startMs + minutes * 60_000) {
    return (
      <span className="countdown">
        <span className="live" aria-hidden="true" />
        Happening now
      </span>
    );
  }
  const a = zonedParts(today, tz);
  const b = zonedParts(at, tz);
  const days = Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
  const text = days <= 0 ? "Today" : days === 1 ? "Tomorrow" : days < 21 ? `In ${days} days` : `In ${Math.round(days / 7)} weeks`;
  return (
    <span className="countdown">
      {days <= 1 && <span className="live" aria-hidden="true" />}
      {text}
    </span>
  );
}

function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n).replace(/\s+\S*$/, "")}…` : one;
}
