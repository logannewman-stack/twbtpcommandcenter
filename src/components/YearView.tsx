import Link from "next/link";
import { CAPACITIES, MONTH_NAMES, PROGRAM_NAME, bandFor, capacity, room } from "@/lib/program";
import type { WomanYear } from "@/lib/data/progress";
import { oneThingTitle } from "@/lib/data/progress";
import { formatMonthDay, timeAgo } from "@/lib/time";
import type { MonthRow } from "@/lib/types";
import { curly } from "@/lib/typeset";
import { Compass } from "./Compass";
import { Icon } from "./Icons";

type Props = {
  year: WomanYear;
  months: MonthRow[];
  /** This program month (1 to 12). */
  current: number;
  today: Date;
  /** The viewer's time zone. */
  tz: string;
  /** Signed links for her Wall photos, by Wall item id. */
  photos: Record<string, string | null>;
};

/**
 * A woman's whole year in one place: how she settled in, her Compass and Blueprint, and each month
 * (her one thing, Book Club, notes, the Table and the Wall). Written to her ("you") on her own page
 * and about her ("she") on Leah's. What Leah may not see never reaches this component.
 */
export function YearView({ year, months, current, today, tz, photos }: Props) {
  const self = year.lens === "self";
  const s = year.summary;
  const her = self ? "your" : "her";
  const Her = self ? "Your" : "Her";
  const she = self ? "you" : s.first_name;

  const steps = [
    {
      done: s.steps.calendar !== null,
      label: `Added the sessions to ${her} calendar`,
      when: s.steps.calendar ? formatMonthDay(s.steps.calendar, tz) : null,
    },
    { done: s.steps.profile, label: "Started Get to Know Me", when: null },
    { done: s.steps.library !== null, label: "Opened the Library", when: s.steps.library ? formatMonthDay(s.steps.library, tz) : null },
    {
      done: s.assessedAt !== null,
      label: year.assessments > 1 ? `Took the Capacity Assessment ${year.assessments} times` : "Took the Capacity Assessment",
      when: s.assessedAt ? formatMonthDay(s.assessedAt, tz) : null,
    },
    {
      done: s.blueprintReady,
      label: s.blueprintReady ? `${Her} Blueprint is ready` : `${Her} Blueprint is being prepared`,
      when: s.blueprintReady && year.blueprint?.uploadedAt ? formatMonthDay(year.blueprint.uploadedAt, tz) : null,
    },
  ];
  const north = year.blueprint?.trueNorth ? capacity(year.blueprint.trueNorth) : null;
  const chosenSoFar = year.months.filter((m) => m.month <= current && m.oneThing).length;
  const bookSoFar = year.months.filter((m) => m.month <= current && m.book?.optedIn).length;
  const ahead = year.months.filter((m) => m.month > current);
  // Leah always sees the numbers. A woman sees hers once there is one to see.
  const showNumbers = !self || chosenSoFar + bookSoFar + s.posts + s.replies + s.wall > 0;

  return (
    <div className="stack">
      <div className="grid grid-2">
        <section className="card" aria-labelledby="yr-settle">
          <p className="label" id="yr-settle">
            Settling in
          </p>
          <ul className="yr-steps">
            {steps.map((step) => (
              <li key={step.label} className={step.done ? "is-done" : undefined}>
                <span className="yr-tick" aria-hidden="true">
                  {step.done && <Icon name="check" />}
                </span>
                <span className="yr-step-text">
                  {step.label}
                  <span className="sr-only">{step.done ? ", done" : ", not yet"}</span>
                </span>
                <span className="meta small yr-step-when">{step.when ?? (step.done ? "" : "Not yet")}</span>
              </li>
            ))}
          </ul>
          <dl className="yr-facts">
            <div>
              <dt>Becoming Buddies</dt>
              <dd>{year.buddies.length ? year.buddies.join(" and ") : "Not paired yet this season"}</dd>
            </div>
            {year.privateLine && (
              <div>
                <dt>Private line</dt>
                <dd>
                  {year.privateLine.messages === 0
                    ? "Quiet so far"
                    : `${year.privateLine.messages} ${year.privateLine.messages === 1 ? "note" : "notes"}, the last ${timeAgo(year.privateLine.lastAt!, today, tz)}`}
                </dd>
              </div>
            )}
            <div>
              <dt>Last stopped by</dt>
              <dd>{s.last_seen_at ? timeAgo(s.last_seen_at, today, tz) : "Not yet"}</dd>
            </div>
          </dl>
          {showNumbers && (
            <>
            <p className="label" style={{ margin: "24px 0 12px" }}>
              {Her} year in numbers
            </p>
            <dl className="yr-numbers">
              <div>
                <dt>{self ? "Months with your one thing" : "Months with a one thing"}</dt>
                <dd>
                  {chosenSoFar}
                  <small> of {current}</small>
                </dd>
              </div>
              <div>
                <dt>Book Club months</dt>
                <dd>
                  {bookSoFar}
                  <small> of {current}</small>
                </dd>
              </div>
              <div>
                <dt>At the Table</dt>
                <dd>
                  {s.posts + s.replies}
                  <small> {s.posts + s.replies === 1 ? "post or reply" : "posts and replies"}</small>
                </dd>
              </div>
              <div>
                <dt>On the Wall</dt>
                <dd>
                  {s.wall}
                  <small> shared</small>
                </dd>
              </div>
            </dl>
            </>
          )}
        </section>

        <section className="card yr-compass" aria-labelledby="yr-compass">
          <p className="label" id="yr-compass">
            {Her} Becoming Compass
          </p>
          {year.latestScores ? (
            <>
              <Compass
                scores={year.latestScores}
                compare={year.assessments > 1 ? year.firstScores : null}
                compareLabel={year.firstScores ? `${her} first scores, ${formatMonthDay(year.firstScores.takenAt, tz)}` : undefined}
              />
              <ul className="yr-scores">
                {CAPACITIES.map((c) => {
                  const now = year.latestScores![c.key];
                  const was = year.assessments > 1 ? year.firstScores![c.key] : null;
                  return (
                    <li key={c.key}>
                      <span>{c.label}</span>
                      <span className="yr-score">
                        {now}
                        {was !== null && was !== now && <span className="meta small"> from {was}</span>}
                      </span>
                      <span className="meta small">{bandFor(now)}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="empty">{self ? "Your scores appear here once you take the Capacity Assessment." : "Her scores appear here once she takes the Capacity Assessment."}</p>
          )}
          {year.blueprint?.statement && (
            <blockquote className="yr-statement">
              <p className="label" style={{ marginBottom: 6 }}>
                {Her} Becoming Statement
              </p>
              <p>{curly(year.blueprint.statement)}</p>
            </blockquote>
          )}
          {north && (
            <p className="small" style={{ margin: 0 }}>
              True north: <strong style={{ color: "var(--navy)", fontWeight: 500 }}>{north.full}</strong>
              {year.blueprint?.trueNorthLine ? `. ${year.blueprint.trueNorthLine}` : ""}
            </p>
          )}
          {year.blueprint?.word && (
            <p className="small" style={{ margin: 0 }}>
              Word for the year: <strong style={{ color: "var(--navy)", fontWeight: 500 }}>{year.blueprint.word}</strong>
            </p>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="yr-months">
        <div className="section-head" style={{ marginBottom: 8 }}>
          <div>
            <p className="label" id="yr-months" style={{ marginBottom: 6 }}>
              Month by month
            </p>
            <p className="small" style={{ margin: 0 }}>
              {self
                ? "Your one thing, Book Club, your notes and what you shared, for each month of the year."
                : `${s.first_name}'s one thing, Book Club, notes she shared with you, and what she brought to the Table and the Wall.`}
            </p>
          </div>
        </div>
        <ol className="yr-months">
          {year.months.filter((m) => m.month <= current).map((m) => {
            const info = months.find((x) => x.month === m.month);
            const theme = info ? (info.theme === PROGRAM_NAME ? "Identity" : info.theme) : "";
            const state = m.month < current ? "past" : "now";
            const things: React.ReactNode[] = [];
            const one = oneThingTitle(m.oneThing ?? undefined);
            if (one) things.push(<span key="one" className="yr-chip yr-chip--gold">One thing: {one}</span>);
            if (m.book?.optedIn) things.push(<span key="book" className="yr-chip">Book Club{info?.book ? `: ${info.book}` : ""}</span>);
            if (m.posts || m.replies) {
              const bits = [m.posts ? `${m.posts} ${m.posts === 1 ? "post" : "posts"}` : "", m.replies ? `${m.replies} ${m.replies === 1 ? "reply" : "replies"}` : ""];
              things.push(<span key="table" className="yr-chip">At the Table: {bits.filter(Boolean).join(", ")}</span>);
            }
            if (m.wall) things.push(<span key="wall" className="yr-chip">On the Wall: {m.wall}</span>);
            const quiet = state === "now" ? (self ? "Nothing chosen yet this month. There's no hurry." : "Nothing chosen yet this month.") : "A quiet month.";
            return (
              <li key={m.month} className={`yr-month yr-month--${state}`} aria-current={state === "now" ? "date" : undefined}>
                <div className="yr-when">
                  <span className="yr-m">{MONTH_NAMES[m.month - 1]}</span>
                  <span className="yr-t">{theme}</span>
                </div>
                <div className="yr-what">
                  {things.length ? <div className="yr-chips">{things}</div> : <p className="meta small" style={{ margin: 0 }}>{quiet}</p>}
                  {m.book?.action && (
                    <p className="yr-line">
                      <span className="k">{Her} one action</span> {curly(m.book.action)}
                      {m.book.toldSomeone && <span className="meta small"> · told someone</span>}
                    </p>
                  )}
                  {m.notes.map((n, i) => (
                    <blockquote key={i} className="yr-note">
                      <p>{curly(n.body)}</p>
                      <footer className="meta small">
                        {self ? (n.shared ? "Shared with Leah" : "Just for you") : "Shared with you"} · {formatMonthDay(n.updatedAt, tz)}
                      </footer>
                    </blockquote>
                  ))}
                </div>
              </li>
            );
          })}
          {ahead.length > 0 && (
            <li className="yr-month yr-month--ahead">
              <div className="yr-when">
                <span className="yr-m">Still ahead</span>
                <span className="yr-t">
                  {ahead.length} {ahead.length === 1 ? "month" : "months"}
                </span>
              </div>
              <div className="yr-what">
                <ul className="yr-ahead">
                  {ahead.map((m) => {
                    const info = months.find((x) => x.month === m.month);
                    return (
                      <li key={m.month}>
                        <span>{MONTH_NAMES[m.month - 1]}</span> {info ? (info.theme === PROGRAM_NAME ? "Identity" : info.theme) : ""}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          )}
        </ol>
      </section>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="yr-table">
          <p className="label" id="yr-table">
            {self ? "What you shared at the Table" : `What ${she} shared at the Table`}
          </p>
          {year.recentPosts.length ? (
            <ul className="yr-posts">
              {year.recentPosts.map((p) => (
                <li key={p.id}>
                  <p className="meta small" style={{ margin: 0 }}>
                    {room(p.room)?.name ?? "The Table"} · {timeAgo(p.createdAt, today, tz)} · {p.replies === 1 ? "1 reply" : `${p.replies} replies`}
                    {p.anonymous && <> · {self ? "without your name" : "posted without her name"}</>}
                  </p>
                  <p style={{ margin: "4px 0" }}>{curly(clip(p.body, 180))}</p>
                  <Link className="small" href={`/table/post/${p.id}`}>
                    Open the conversation
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">{self ? "Nothing yet. The Table is there whenever you want it." : "Nothing at the Table yet."}</p>
          )}
          {s.posts + s.replies > 0 && (
            <p className="meta small" style={{ margin: "12px 0 0" }}>
              {s.posts === 1 ? "1 post" : `${s.posts} posts`} and {s.replies === 1 ? "1 reply" : `${s.replies} replies`} this year.
            </p>
          )}
        </section>

        <section className="card" aria-labelledby="yr-wall">
          <p className="label" id="yr-wall">
            {Her} Celebration Wall
          </p>
          {year.recentWall.length ? (
            <ul className="yr-wall">
              {year.recentWall.map((w) => (
                <li key={w.id}>
                  {photos[w.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photos[w.id]!} alt="" loading="lazy" />
                  ) : (
                    <span className="yr-wall-mark" aria-hidden="true">
                      <Icon name={w.kind === "gratitude" ? "heart" : "spark"} />
                    </span>
                  )}
                  <span>
                    <span className="meta small" style={{ display: "block" }}>
                      {w.kind === "vision" ? "Vision board" : w.kind === "gratitude" ? "Gratitude" : "Progress"} · {formatMonthDay(w.createdAt, tz)}
                    </span>
                    {w.word ? <>Word for the year: <em>{w.word}</em></> : w.body ? curly(clip(w.body, 120)) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">{self ? "Nothing yet. Share a win whenever you have one." : "Nothing on the Wall yet."}</p>
          )}
        </section>
      </div>
    </div>
  );
}

function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n).replace(/\s+\S*$/, "")}…` : one;
}
