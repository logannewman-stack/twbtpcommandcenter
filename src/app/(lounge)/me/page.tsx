import type { Metadata } from "next";
import { requireMember, canWrite } from "@/lib/auth";
import { bookClubCalendarLinks, mainCalendarLinks } from "@/lib/calendar-links";
import { sql } from "@/lib/db";
import { STATE_NAMES } from "@/lib/meet";
import { CANDIES, ENNEAGRAM, LOVE_LANGUAGES, MONTH_NAMES, WHY_DENTISTRY_THEMES, levelLabel } from "@/lib/program";
import { US_TIME_ZONES, formatDayLong, now } from "@/lib/time";
import { CalendarButton } from "@/components/CalendarButton";
import { QuietWeek } from "@/components/QuietWeek";
import { ProfileForm } from "./ProfileForm";
import { NotificationForm, PhotoForm } from "./SettingsForms";

export const metadata: Metadata = { title: "Get to Know Me" };

export default async function MePage() {
  const me = await requireMember();
  const [profile] = await sql<Record<string, string | number | boolean | string[] | null>[]>`select * from profiles where member_id = ${me.id}`;
  const [settings] = await sql<{ friday_summary: boolean; session_reminder: boolean; replies: boolean; buddy: boolean; blueprint: boolean; quiet_until: Date | null }[]>`
    select * from notification_settings where member_id = ${me.id}`;
  const [bc] = await sql<{ opted_in: boolean }[]>`select opted_in from book_club where member_id = ${me.id} order by month desc limit 1`;
  const s = settings ?? { friday_summary: true, session_reminder: true, replies: true, buddy: true, blueprint: true, quiet_until: null };
  const quiet = s.quiet_until && s.quiet_until > now() ? s.quiet_until : null;

  const options = {
    states: Object.entries(STATE_NAMES)
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label })),
    months: MONTH_NAMES.map((m, i) => ({ value: String(i + 1), label: m })),
    candies: CANDIES.map((c) => ({ value: c, label: c })),
    enneagram: ENNEAGRAM.map((e) => ({ value: e, label: e === "not_sure" ? "Not sure yet" : `Type ${e}` })),
    love: LOVE_LANGUAGES.map((l) => ({ value: l, label: l })),
    themes: WHY_DENTISTRY_THEMES,
  };

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">Get to Know Me</p>
        <h1 className="page-title">Let them know you.</h1>
        <p className="page-lede">
          Answer what you like and skip the rest. Your answers are shared with the group of 20 and feed the charts on Meet the Twenty. You can come back and change them anytime.
        </p>
      </header>

      <ProfileForm profile={profile ?? { hardest_part_anonymous: true }} options={options} readOnly={!canWrite(me)} />

      <section id="settings" className="stack" aria-labelledby="settings-title" style={{ scrollMarginTop: 20 }}>
        <div>
          <p className="label">Settings</p>
          <h2 className="card-title" id="settings-title">
            Your account
          </h2>
          <p className="meta">{levelLabel(me.level)}</p>
        </div>
        <div className="grid grid-2">
          <div className="card stack-sm">
            <PhotoForm hasPhoto={Boolean(me.photo_path)} />
          </div>
          <div className="card stack-sm">
            <p className="label">Your calendar</p>
            <p>Every session, monthly theme and our day at Pier Sixty-Six, kept up to date on its own.</p>
            <CalendarButton links={mainCalendarLinks(me.calendar_token)} />
            {bc?.opted_in && (
              <>
                <p className="small" style={{ marginTop: 10 }}>
                  You&apos;re reading along with Book Club, so it has its own calendar too.
                </p>
                <CalendarButton links={bookClubCalendarLinks(me.calendar_token)} label="Add Book Club to my calendar" />
              </>
            )}
          </div>
          <div className="card stack-sm">
            <p className="label">A quiet week</p>
            <p>Pauses the Friday summary and alerts until Monday. Session reminders still come, so you won&apos;t lose a Friday.</p>
            <QuietWeek quietUntilText={quiet ? formatDayLong(quiet, me.time_zone) : null} />
          </div>
          <div className="card stack-sm">
            <p className="label">Your things</p>
            <p>Download your private notes and everything you&apos;ve shared at the Table, anytime. Your Blueprint downloads from My Blueprint.</p>
            <a className="btn" href="/lounge/me/export">
              Download my notes and posts
            </a>
          </div>
          <div className="card stack-sm span-all">
            <NotificationForm email={me.email} settings={s} timeZone={me.time_zone} zones={US_TIME_ZONES} />
          </div>
        </div>
      </section>
    </div>
  );
}
