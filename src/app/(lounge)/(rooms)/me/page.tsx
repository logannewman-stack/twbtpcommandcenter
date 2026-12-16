import Link from "next/link";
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
import { signedUrl } from "@/lib/storage";
import { fullName, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";

// The questions she can answer, for the gentle progress line. Nothing here is required.
const QUESTIONS = [
  "city", "state", "practice", "birthday_month", "years_in_dentistry", "kids_count", "kids_names", "pets",
  "candy", "favorite_color", "favorite_movie", "coffee_order", "song", "perfect_saturday", "vacation_spot", "surprising_fact",
  "enneagram", "human_design", "love_language", "recharge",
  "why_dentistry", "hardest_part", "ask_me_about", "book_that_changed", "best_advice", "hope_this_year",
];

const PARTS = [
  { id: "part-basics", label: "The basics" },
  { id: "part-fun", label: "The fun stuff" },
  { id: "part-wired", label: "How you're wired" },
  { id: "part-heart", label: "The heart of it" },
  { id: "settings", label: "Settings" },
];

export const metadata: Metadata = { title: "Get to Know Me" };

export default async function MePage() {
  const me = await requireMember();
  const [profile] = await sql<Record<string, string | number | boolean | string[] | null>[]>`select * from profiles where member_id = ${me.id}`;
  const [settings] = await sql<{ friday_summary: boolean; session_reminder: boolean; replies: boolean; buddy: boolean; blueprint: boolean; quiet_until: Date | null }[]>`
    select * from notification_settings where member_id = ${me.id}`;
  const [bc] = await sql<{ opted_in: boolean }[]>`select opted_in from book_club where member_id = ${me.id} order by month desc limit 1`;
  const s = settings ?? { friday_summary: true, session_reminder: true, replies: true, buddy: true, blueprint: true, quiet_until: null };
  const quiet = s.quiet_until && s.quiet_until > now() ? s.quiet_until : null;
  const photo = me.photo_path ? await signedUrl(me.photo_path) : null;
  const answered = profile
    ? QUESTIONS.filter((k) => {
        const v = profile[k];
        return v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);
      }).length
    : 0;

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
      <header className="page-head" style={{ marginBottom: 0 }}>
        <p className="label">Get to Know Me</p>
        <h1 className="page-title">Let them know you.</h1>
        <p className="page-lede">
          Answer what you like and skip the rest. Your answers are shared with the group of 20 and feed the charts on Meet the Twenty. Come back and change them anytime.
        </p>
      </header>

      <section className="card me-hero" aria-label="Your profile">
        <Avatar initials={initials(me)} photoUrl={photo} size="xl" tone="gold" />
        <div className="me-hero__text">
          <p className="me-name">{[me.honorific, fullName(me)].filter(Boolean).join(" ")}</p>
          <p className="meta" style={{ margin: 0 }}>
            {levelLabel(me.level)}
            {profile?.city ? ` · ${profile.city}${profile.state ? `, ${profile.state}` : ""}` : ""}
          </p>
          <div className="me-progress">
            <div className="progress" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={answered}>
              <i style={{ width: `${Math.round((answered / QUESTIONS.length) * 100)}%` }} />
            </div>
            <span className="small">
              {answered === 0 ? "Start anywhere. Even one answer helps." : `${answered} of ${QUESTIONS.length} answered. Every one is optional.`}
            </span>
          </div>
        </div>
      </section>

      <nav className="pills section-pills" aria-label="Jump to a part">
        {PARTS.map((p) => (
          <a key={p.id} className="pill" href={`#${p.id}`}>
            {p.label}
          </a>
        ))}
      </nav>

      <ProfileForm profile={profile ?? { hardest_part_anonymous: true }} options={options} readOnly={!canWrite(me)} />

      <section id="settings" className="stack" aria-labelledby="settings-title" style={{ scrollMarginTop: 20 }}>
        <div>
          <p className="label" style={{ marginBottom: 6 }}>
            Settings
          </p>
          <h2 className="section-title" id="settings-title">
            Your account
          </h2>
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
            <div>
              <QuietWeek quietUntilText={quiet ? formatDayLong(quiet, me.time_zone) : null} />
            </div>
          </div>
          <div className="card stack-sm">
            <p className="label">Username and password</p>
            <p>
              Your username is <strong>{me.email}</strong>. Change your password here whenever you like.
            </p>
            <Link className="btn" href="/account" style={{ alignSelf: "flex-start" }}>
              Change my password
            </Link>
          </div>
          <div className="card stack-sm">
            <p className="label">A quick tour</p>
            <p>A short walk through each room: what it&apos;s for and what you can do there. Two minutes, start to finish.</p>
            <Link className="btn" href="/me?tour=1" style={{ alignSelf: "flex-start" }}>
              Take the tour
            </Link>
          </div>
          <div className="card stack-sm">
            <p className="label">Your things</p>
            <p>Download your private notes and everything you&apos;ve shared at the Table, anytime. Your Blueprint downloads from My Blueprint.</p>
            <a className="btn" href="/lounge/me/export" style={{ alignSelf: "flex-start" }}>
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
