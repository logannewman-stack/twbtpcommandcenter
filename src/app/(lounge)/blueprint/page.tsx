import type { Metadata } from "next";
import { requireMember, canWrite } from "@/lib/auth";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";
import { getMonths } from "@/lib/data/program-data";
import { CAPACITIES, COMPASS_PAGE, MONTH_NAMES, capacity } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { formatMonthDay, now, programMonth } from "@/lib/time";
import type { AssessmentRow } from "@/lib/types";
import { Compass, ScoreList } from "@/components/Compass";
import { YearStrip } from "@/components/YearStrip";
import { StatementEditor } from "./StatementEditor";
import { Notes } from "./Notes";
import { RetakeReminder } from "./RetakeReminder";
import { saveScentIntake } from "@/app/actions/member";

export const metadata: Metadata = { title: "My Blueprint" };

export default async function BlueprintPage() {
  const me = await requireMember();
  const tz = me.time_zone;
  const month = programMonth(now(), tz);
  const months = await getMonths();
  const thisMonth = months.find((m) => m.month === month)!;

  const [bp] = await sql<{ pdf_path: string | null; statement: string | null; true_north: string | null; true_north_line: string | null }[]>`
    select pdf_path, statement, true_north, true_north_line from blueprints where member_id = ${me.id}`;
  const assessments = await sql<AssessmentRow[]>`
    select id, taken_at, source, energy, emotional, decision, leadership, relationship
    from assessments where member_id = ${me.id} order by taken_at asc`;
  const notes = await sql<{ id: string; month: number; body: string; shared_with_leah: boolean; updated_at: Date }[]>`
    select id, month, body, shared_with_leah, updated_at from notes where member_id = ${me.id} order by updated_at desc`;
  const [profile] = await sql<{ scent_preferences: string | null; delivery_address: string | null }[]>`
    select scent_preferences, delivery_address from profiles where member_id = ${me.id}`;

  const first = assessments[0] ?? null;
  const latest = assessments.length > 1 ? assessments[assessments.length - 1] : null;
  const pdf = bp?.pdf_path ? await signedUrl(bp.pdf_path) : null;
  const pdfDownload = bp?.pdf_path ? await signedUrl(bp.pdf_path, { download: "My 2027 Becoming Blueprint.pdf" }) : null;
  const north = bp?.true_north ? capacity(bp.true_north) : null;
  const writable = canWrite(me);
  const checkInMonth = [4, 7, 10].find((m) => m >= month) ?? null;
  const scores = (a: AssessmentRow) => ({ energy: a.energy, emotional: a.emotional, decision: a.decision, leadership: a.leadership, relationship: a.relationship });

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">My Blueprint</p>
        <h1 className="page-title">Your direction for the year.</h1>
      </header>

      <section className="card card--navy" aria-labelledby="statement">
        <p className="label" id="statement">
          My Becoming Statement
        </p>
        <StatementEditor statement={bp?.statement ?? ""} readOnly={!writable} />
      </section>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="compass">
          <p className="label" id="compass">
            My Becoming Compass
          </p>
          {first ? (
            <div className="stack-sm">
              <Compass scores={scores(latest ?? first)} compare={latest ? scores(first) : null} compareLabel={`your first scores, ${formatMonthDay(first.taken_at, tz)}`} />
              {latest && (
                <p className="small" style={{ textAlign: "center" }}>
                  Solid shape: {formatMonthDay(latest.taken_at, tz)}. Dashed line: {formatMonthDay(first.taken_at, tz)}.
                </p>
              )}
              <ScoreList
                scores={scores(latest ?? first)}
                compare={latest ? scores(first) : null}
                firstLabel={formatMonthDay(first.taken_at, tz)}
                compareLabel={latest ? formatMonthDay(latest.taken_at, tz) : undefined}
              />
              {pdf && (
                <a className="btn btn--small" href={`${pdf}#page=${COMPASS_PAGE}`} target="_blank" rel="noopener noreferrer">
                  Open my Compass page
                </a>
              )}
            </div>
          ) : (
            <div className="stack-sm">
              <p>Your Compass is drawn from your Personal Capacity Assessment. It takes about ten minutes, and there are no wrong answers.</p>
              <a className="btn btn--primary" href={`${env.appUrl}/assessment`}>
                Take the assessment
              </a>
              <p className="small">Use the same email you use here, and your scores will appear on this page.</p>
            </div>
          )}
        </section>

        <div className="stack">
          <section className="card" aria-labelledby="north">
            <p className="label" id="north">
              My true north this year
            </p>
            {north ? (
              <>
                <h2 className="card-title">{north.full}</h2>
                <p style={{ marginTop: 6 }}>{bp?.true_north_line || north.line}</p>
              </>
            ) : (
              <p>Leah will choose this with you when she prepares your Blueprint.</p>
            )}
          </section>

          <section className="card" aria-labelledby="checkin">
            <p className="label" id="checkin">
              Quarterly check in
            </p>
            {checkInMonth ? (
              <>
                <p>
                  In {MONTH_NAMES[checkInMonth - 1]}, retake your Capacity Assessment if you&apos;d like. You&apos;ll see this year&apos;s scores side by side, so you can see how far
                  you&apos;ve come.
                </p>
                {checkInMonth === month ? (
                  <a className="btn btn--primary" href={`${env.appUrl}/assessment`}>
                    Retake the assessment
                  </a>
                ) : (
                  <RetakeReminder on={me.retake_reminder} monthName={MONTH_NAMES[checkInMonth - 1]} readOnly={!writable} />
                )}
              </>
            ) : (
              <p>The check ins for this year are done. Look how far you&apos;ve come.</p>
            )}
          </section>

          {pdf && (
            <section className="card" aria-labelledby="whole">
              <p className="label" id="whole">
                My whole Blueprint
              </p>
              <div className="row">
                <a className="btn btn--primary" href={pdf} target="_blank" rel="noopener noreferrer">
                  Open my Blueprint
                </a>
                <a className="btn" href={pdfDownload!}>
                  Download
                </a>
              </div>
            </section>
          )}
        </div>
      </div>

      <section className="card" aria-labelledby="year">
        <p className="label" id="year">
          My year at a glance
        </p>
        <YearStrip months={months} current={month} tz={tz} />
      </section>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="pages">
          <p className="label" id="pages">
            My {MONTH_NAMES[month - 1]} pages
          </p>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack-sm">
            {thisMonth.blueprint_pages.map((p) => (
              <li key={p.page} className="row-between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                <span style={{ color: "var(--navy)", fontWeight: 500 }}>{p.title}</span>
                {pdf ? (
                  <a className="btn btn--small" href={`${pdf}#page=${p.page}`} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title}`}>
                    Open
                  </a>
                ) : (
                  <span className="meta small">Page {p.page}</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="notes">
          <p className="label" id="notes">
            My private notes
          </p>
          <Notes notes={notes.map((n) => ({ ...n, monthName: MONTH_NAMES[n.month - 1] }))} readOnly={!writable} />
        </section>
      </div>

      {me.level !== "becoming" && (
        <section className="card" aria-labelledby="scent">
          <p className="label" id="scent">
            Your Becoming Scent
          </p>
          <p>Leah is having a scent made just for you. Tell her a little about what you love, and where to send it. Only Leah sees this.</p>
          <form action={saveScentIntake} className="form-grid form-grid-2">
            <label className="field">
              <span>Scents you love</span>
              <textarea name="scent_preferences" defaultValue={profile?.scent_preferences ?? ""} placeholder="Fresh and green, warm vanilla, something like a garden after rain…" />
            </label>
            <label className="field">
              <span>Where should we send it?</span>
              <textarea name="delivery_address" defaultValue={profile?.delivery_address ?? ""} autoComplete="street-address" />
            </label>
            <div>
              <button className="btn btn--primary" type="submit" disabled={!writable}>
                Save for Leah
              </button>
            </div>
          </form>
        </section>
      )}

      <p className="meta small">
        {CAPACITIES.length} capacities, each scored out of 25: 5 to 9 Ready for Attention, 10 to 14 Feeling Stretched, 15 to 19 Growing Capacity, 20 to 25 Current Strength.
      </p>
    </div>
  );
}
