import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { groupProfiles } from "@/lib/data/profiles";
import { buildMeetCharts, MIN_ANSWERS, STATE_NAMES, STATE_TILES } from "@/lib/meet";
import { MONTH_NAMES } from "@/lib/program";
import { signedUrls } from "@/lib/storage";
import { now, zonedParts } from "@/lib/time";
import { Avatar } from "@/components/Avatar";

export const metadata: Metadata = { title: "Meet the Twenty" };

/** How many more answers a chart needs before it opens, in words. */
function moreToGo(answered: number) {
  const left = MIN_ANSWERS - answered;
  return left === 1 ? "One more to go" : `${left === 2 ? "Two" : "Three"} more to go`;
}

export default async function MeetPage() {
  const me = await requireMember();
  const today = zonedParts(now(), me.time_zone);
  const profiles = await groupProfiles();
  const c = buildMeetCharts(profiles, profiles.length, { month: today.month, day: today.day });
  const photos = await signedUrls(profiles.map((p) => p.photo_path).filter(Boolean) as string[]);
  const photoFor = new Map(profiles.filter((p) => p.photo_path).map((p, i) => [p.member_id, photos[i]]));
  // A number only shows once there is one, so a new group never reads as a row of zeros.
  const numbers = (
    [
      [c.top.women, "woman practice owner", "women practice owners"],
      [c.top.states, "state", "states"],
      [c.top.kids, "kid between us", "kids between us"],
      [c.top.years, "year in dentistry, together", "years in dentistry, together"],
    ] as const
  ).filter(([n]) => n > 0);
  // The charts still waiting for answers share one card instead of each taking its own.
  const waiting = [
    { id: "bdays", label: "Birthdays by month", ...c.birthdays },
    { id: "candy", label: "Favorite candy", ...c.candy },
    { id: "where", label: "Where we live", ...c.states },
    { id: "enn", label: "Enneagram", ...c.enneagram },
    { id: "kids", label: "Kids", ...c.kids },
    { id: "why", label: "Why we chose dentistry", ...c.why },
    { id: "colors", label: "Favorite colors", ...c.colors },
    { id: "hardest", label: "The hardest part, in our words", ...c.hardest },
  ].filter((x) => !x.show);
  const maxB = Math.max(1, ...c.birthdays.byMonth);
  const maxCandy = Math.max(1, ...c.candy.bars.map((b) => b.count));
  const maxEnn = Math.max(1, ...c.enneagram.bars.map((b) => b.count));
  const maxState = Math.max(1, ...Object.values(c.states.counts));
  const maxWhy = Math.max(1, ...c.why.chips.map((x) => x.count));

  const shade = (n: number) => {
    if (!n) return undefined;
    const t = n / maxState;
    if (t > 0.66) return { background: "#14233C", color: "#FBF8F2" };
    if (t > 0.33) return { background: "#A8875A", color: "#14233C" };
    return { background: "#D9BD86", color: "#14233C" };
  };

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">Meet the Twenty</p>
        <h1 className="page-title">Twenty women. One table.</h1>
        <p className="page-lede">Everything here comes from the questions each woman chose to answer. The charts update as more answers come in.</p>
        <Link className="btn" href="/me" style={{ marginTop: 14 }}>
          Fill in my answers
        </Link>
      </header>

      <section aria-label="Us, in numbers" className="grid grid-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
        {numbers.map(([n, one, many]) => (
          <div key={many} className="card stat-tile">
            <div className="big-number">{n}</div>
            <div className="stat-label">{n === 1 ? one : many}</div>
          </div>
        ))}
      </section>

      {waiting.length < 8 && (
        <div className="grid grid-2">
          {c.birthdays.show && (
            <section className="card" aria-labelledby="bdays">
              <p className="label" id="bdays">
                Birthdays by month
              </p>
              {c.birthdays.nextUp && (
                <p className="small">
                  Next up: {c.birthdays.nextUp.name} on {MONTH_NAMES[c.birthdays.nextUp.month - 1]} {c.birthdays.nextUp.day}
                </p>
              )}
              <div className="month-bars" role="img" aria-label={c.birthdays.byMonth.map((n, i) => `${MONTH_NAMES[i]} ${n}`).join(", ")}>
                {c.birthdays.byMonth.map((n, i) => (
                  <div className="col" key={i}>
                    <span>{n || ""}</span>
                    <div className={`b${i + 1 === today.month ? " b--now" : ""}`} style={{ height: `${(n / maxB) * 80}%` }} />
                    <span>{MONTH_NAMES[i][0]}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {c.candy.show && (
            <section className="card" aria-labelledby="candy">
              <p className="label" id="candy">
                Favorite candy
              </p>
              <p className="small">Tap a candy to see who picked it.</p>
              <div className="bars">
                {c.candy.bars.map((b) => (
                  <details key={b.label}>
                    <summary className="bar-row" style={{ cursor: "pointer", minHeight: 32 }}>
                      <span>{b.label}</span>
                      <span className="bar-track">
                        <span className="bar-fill" style={{ width: `${(b.count / maxCandy) * 100}%`, display: "block" }} />
                      </span>
                      <span>{b.count}</span>
                    </summary>
                    <p className="small" style={{ margin: "4px 0 8px" }}>
                      {b.names.join(", ")}
                    </p>
                  </details>
                ))}
              </div>
              <p className="meta small" style={{ marginTop: 10 }}>
                {c.candy.bars[0].label} is winning, for now.
              </p>
            </section>
          )}

          {c.states.show && (
            <section className="card" aria-labelledby="where">
              <p className="label" id="where">
                Where we live
              </p>
              <p className="small">Darker states have more of us.</p>
              <div className="tile-map" role="img" aria-label={Object.entries(c.states.counts).map(([s, n]) => `${STATE_NAMES[s]} ${n}`).join(", ")}>
                {Array.from({ length: 8 * 12 }, (_, idx) => {
                  const row = Math.floor(idx / 12);
                  const col = idx % 12;
                  const tile = STATE_TILES.find(([, r, cc]) => r === row && cc === col);
                  if (!tile) return <span key={idx} />;
                  const n = c.states.counts[tile[0]] ?? 0;
                  return (
                    <span key={idx} className="s" style={shade(n)} title={`${STATE_NAMES[tile[0]]}: ${n}`}>
                      {tile[0]}
                    </span>
                  );
                })}
              </div>
              {c.states.most.length > 0 && <p className="meta small" style={{ marginTop: 10 }}>Most of us: {c.states.most.join(", ")}</p>}
            </section>
          )}

          {c.enneagram.show && (
            <section className="card" aria-labelledby="enn">
              <p className="label" id="enn">
                Enneagram
              </p>
              <p className="small">For the ones who know their number.</p>
              <div className="bars">
                {c.enneagram.bars.map((b) => (
                  <div className="bar-row" key={b.label}>
                    <span>{b.label === "Not sure yet" ? b.label : `Type ${b.label}`}</span>
                    <span className="bar-track">
                      <span className="bar-fill" style={{ width: `${(b.count / maxEnn) * 100}%`, display: "block" }} />
                    </span>
                    <span>{b.count}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {c.kids.show && (
            <section className="card" aria-labelledby="kids">
              <p className="label" id="kids">
                Kids
              </p>
              <p className="small">{c.top.kids} kids between us. Each dot is one woman.</p>
              <div className="stack-sm">
                {c.kids.buckets.map((b) => (
                  <div key={b.label} className="bar-row" style={{ gridTemplateColumns: "90px 1fr 28px" }}>
                    <span>{b.label}</span>
                    <span className="dots" aria-hidden="true">
                      {Array.from({ length: b.count }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                    <span>{b.count}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {c.why.show && (
            <section className="card" aria-labelledby="why">
              <p className="label" id="why">
                Why we chose dentistry
              </p>
              <div className="chips">
                {c.why.chips.map((x) => (
                  <span key={x.label} className="chip" style={{ fontSize: 14 + (x.count / maxWhy) * 8 }}>
                    {x.label} · {x.count}
                  </span>
                ))}
              </div>
            </section>
          )}

          {c.colors.show && (
            <section className="card" aria-labelledby="colors">
              <p className="label" id="colors">
                Favorite colors
              </p>
              <ul className="row" style={{ listStyle: "none", padding: 0, margin: 0, gap: 14 }}>
                {c.colors.swatches.map((s) => (
                  <li key={s.label} className="row" style={{ gap: 8 }}>
                    <span className="swatch" style={{ background: s.hex }} aria-hidden="true" />
                    <span>
                      {s.label} · {s.count}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {c.hardest.show && (
            <section className="card card--blush" aria-labelledby="hardest">
              <p className="label" id="hardest">
                The hardest part, in our words
              </p>
              <div className="stack-sm">
                <p className="small">Shared without names.</p>
                {c.hardest.quotes.map((q, i) => (
                  <blockquote key={i} className="quote" style={{ margin: 0 }}>
                    &ldquo;{q}&rdquo;
                  </blockquote>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {waiting.length > 0 && (
        <section className="card meet-waiting" aria-labelledby="waiting">
          <div>
            <h2 className="card-title" id="waiting">
              {waiting.length === 8 ? "The fun is on its way." : "Still on the way"}
            </h2>
            <p style={{ margin: 0 }}>Each of these opens once three of us have answered, so no one answer stands alone.</p>
          </div>
          <ul>
            {waiting.map((x) => (
              <li key={x.id}>
                <span>{x.label}</span>
                {"answered" in x && x.answered > 0 && <span className="meta small">{moreToGo(x.answered)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="women" className="stack-sm">
        <h2 className="section-title" id="women" style={{ marginBottom: 14 }}>
          The women
        </h2>
        <ul className="grid grid-3" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {profiles.map((p) => {
            const enn = p.enneagram ? (p.enneagram === "not_sure" ? "Enneagram not sure yet" : `Enneagram ${p.enneagram}`) : null;
            return (
              <li key={p.member_id}>
                <Link href={`/meet/${p.member_id}`} className="card card--link woman-card">
                  <Avatar initials={(p.first_name[0] + (p.last_name[0] ?? "")).toUpperCase()} photoUrl={photoFor.get(p.member_id)} tint={p.first_name} />
                  <span className="woman-text">
                    <span className="woman-name">
                      {p.first_name} {p.last_name}
                    </span>
                    {(p.city || p.state) && <span className="meta small woman-place">{[p.city, p.state].filter(Boolean).join(", ")}</span>}
                    {(p.candy || enn) && (
                      <span className="woman-chips">
                        {p.candy && <span className="chip">{p.candy}</span>}
                        {enn && <span className="chip">{enn}</span>}
                      </span>
                    )}
                    {p.ask_me_about && (
                      <span className="woman-ask">
                        <span>Ask me about</span> {p.ask_me_about}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
