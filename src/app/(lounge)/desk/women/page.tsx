import type { Metadata } from "next";
import Link from "next/link";
import { isLeah, requireAdmin } from "@/lib/auth";
import { getMonths } from "@/lib/data/program-data";
import { everyonesYear, oneThingTitle, settledIn, type WomanSummary } from "@/lib/data/progress";
import { LEVELS, MONTH_NAMES, levelLabel } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { now, programMonth, timeAgo } from "@/lib/time";
import { initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icons";

export const metadata: Metadata = { title: "Everyone's year" };

const VIEWS = [
  { key: "", label: "Everyone" },
  ...LEVELS.map((l) => ({ key: l.key, label: l.short })),
  { key: "quiet", label: "Might love a note" },
] as const;

export default async function EveryonesYearPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const me = await requireAdmin();
  const { show = "" } = await searchParams;
  const tz = me.time_zone;
  const today = now();
  const month = programMonth(today, tz);
  const monthName = MONTH_NAMES[month - 1];
  const months = await getMonths();
  const all = await everyonesYear(isLeah(me) ? "leah" : "team");
  const current = all.filter((w) => w.status === "active" || w.status === "invited");

  const fourteen = new Date(today.getTime() - 14 * 86_400_000);
  const sevenDays = new Date(today.getTime() - 7 * 86_400_000);
  const isQuiet = (w: WomanSummary) => w.last_seen_at === null || w.last_seen_at < fourteen;
  const view = VIEWS.some((v) => v.key === show) ? show : "";
  const shown = (view === "quiet" ? current.filter(isQuiet) : view ? all.filter((w) => w.level === view) : all).sort((a, b) =>
    view === "quiet" ? (a.last_seen_at?.getTime() ?? 0) - (b.last_seen_at?.getTime() ?? 0) : 0,
  );
  const photos = Object.fromEntries(await Promise.all(shown.map(async (w) => [w.id, w.photo_path ? await signedUrl(w.photo_path) : null] as const)));

  const settled = current.filter((w) => settledIn(w.steps) === 3).length;
  const chose = current.filter((w) => w.oneThings[month]).length;
  const book = current.filter((w) => w.bookMonths.includes(month)).length;
  const visited = current.filter((w) => w.last_seen_at && w.last_seen_at > sevenDays).length;
  const book_ = months.find((m) => m.month === month)?.book;

  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/desk" className="back-link">
          <Icon name="arrow" className="flip" /> Leah&apos;s Desk
        </Link>
        <p className="label" style={{ marginTop: 6 }}>
          Everyone&apos;s year · {monthName}
        </p>
        <h1 className="page-title">How the twenty are doing.</h1>
        <p className="page-lede">
          Where each woman is in her year, at a glance. Open a name to see her whole year. Notes she keeps to herself stay hers.
        </p>
      </header>

      <section className="desk-stats" aria-label={`${monthName} at a glance`}>
        <Stat icon="home" n={settled} of={current.length} label="with all three first steps done" />
        <Stat icon="spark" n={chose} of={current.length} label={`chose a one thing for ${monthName}`} />
        <Stat icon="book" n={book} of={current.length} label={book_ ? `reading ${book_} together` : `in Book Club for ${monthName}`} />
        <Stat icon="meet" n={visited} of={current.length} label="stopped by in the last seven days" />
      </section>

      <nav className="pills" aria-label="Show">
        {VIEWS.map((v) => (
          <Link key={v.key || "all"} className="pill" href={v.key ? `/desk/women?show=${v.key}` : "/desk/women"} aria-current={view === v.key ? "page" : undefined}>
            {v.label}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="women-list">
        <h2 className="sr-only" id="women-list">
          {VIEWS.find((v) => v.key === view)?.label}
        </h2>
        <div className="pr-head" aria-hidden="true">
          <span>Name</span>
          <span>Settled in</span>
          <span>Blueprint</span>
          <span>One thing, month by month</span>
          <span>Together</span>
          <span>Last visit</span>
        </div>
        {shown.length ? (
          <ul className="pr-list">
            {shown.map((w) => (
              <li key={w.id}>
                <Row w={w} month={month} today={today} tz={tz} photo={photos[w.id]} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty card">{view === "quiet" ? "Everyone has stopped by in the last two weeks." : "No one here yet."}</p>
        )}
      </section>
    </div>
  );
}

function Stat({ icon, n, of, label }: { icon: "home" | "spark" | "book" | "meet"; n: number; of: number; label: string }) {
  return (
    <div className="card stat-tile">
      <span className="tile-icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <div className="big-number">
        {n}
        <small> of {of}</small>
      </div>
      <div className="stat-label">{label}</div>
      <div className="pr-meter" aria-hidden="true">
        <span style={{ width: `${of ? Math.round((n / of) * 100) : 0}%` }} />
      </div>
    </div>
  );
}

function Row({ w, month, today, tz, photo }: { w: WomanSummary; month: number; today: Date; tz: string; photo: string | null }) {
  const steps = [
    { done: w.steps.calendar !== null, label: "Calendar" },
    { done: w.steps.profile, label: "Get to Know Me" },
    { done: w.steps.library !== null, label: "Library" },
  ];
  const settled = steps.filter((s) => s.done).length;
  const together = [
    w.posts ? `${w.posts} ${w.posts === 1 ? "post" : "posts"}` : null,
    w.replies ? `${w.replies} ${w.replies === 1 ? "reply" : "replies"}` : null,
    w.wall ? `${w.wall} on the Wall` : null,
  ].filter(Boolean);
  const dim = w.status === "paused" || w.status === "alumna";
  return (
    <Link href={`/desk/women/${w.id}`} className={`pr-row${dim ? " pr-row--dim" : ""}`}>
      <span className="pr-who">
        <Avatar initials={initials(w)} photoUrl={photo} tint={w.first_name} />
        <span>
          <span className="pr-name">
            {w.first_name} {w.last_name}
          </span>
          <span className="meta small">
            {levelLabel(w.level, true)}
            {w.status !== "active" ? ` · ${{ invited: "Invited", paused: "Paused", alumna: "Alumna" }[w.status] ?? w.status}` : ""}
          </span>
        </span>
      </span>

      <span className="pr-cell">
        <span className="pr-k">Settled in</span>
        <span className="pr-steps" title={steps.map((s) => `${s.label}: ${s.done ? "done" : "not yet"}`).join(", ")}>
          {steps.map((s) => (
            <span key={s.label} className={s.done ? "on" : undefined} aria-hidden="true" />
          ))}
          <span className="pr-v">{settled} of 3</span>
        </span>
      </span>

      <span className="pr-cell">
        <span className="pr-k">Blueprint</span>
        <span className={`status${w.blueprintReady ? " status--done" : w.assessedAt ? " status--part" : ""}`}>
          {w.blueprintReady ? "Ready" : w.assessedAt ? "Being prepared" : "Not yet"}
        </span>
      </span>

      <span className="pr-cell">
        <span className="pr-k">One thing</span>
        <span className="pr-months">
          {MONTH_NAMES.map((name, i) => {
            const m = i + 1;
            const chosen = oneThingTitle(w.oneThings[m]);
            const state = chosen ? "chosen" : m < month ? "open" : m === month ? "now" : "ahead";
            return <span key={name} className={`pr-d pr-d--${state}`} title={`${name}: ${chosen ?? (m > month ? "still ahead" : "nothing chosen")}`} />;
          })}
          <span className="sr-only">
            {(() => {
              const chosen = Object.keys(w.oneThings).filter((k) => Number(k) <= month).length;
              const nowPick = oneThingTitle(w.oneThings[month]);
              return `Chose a one thing in ${chosen} of ${month} ${month === 1 ? "month" : "months"} so far${nowPick ? `, ${nowPick} this month` : ""}.`;
            })()}
          </span>
        </span>
      </span>

      <span className="pr-cell">
        <span className="pr-k">Together</span>
        <span className="small">{together.length ? together.join(" · ") : <span className="meta">Quiet so far</span>}</span>
      </span>

      <span className="pr-cell">
        <span className="pr-k">Last visit</span>
        <span className="small">{w.last_seen_at ? timeAgo(w.last_seen_at, today, tz) : <span className="meta">Not yet</span>}</span>
      </span>

      <Icon name="arrow" className="pr-go" />
    </Link>
  );
}
