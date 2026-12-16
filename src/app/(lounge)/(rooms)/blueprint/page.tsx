import type { Metadata } from "next";
import { requireMember, canWrite } from "@/lib/auth";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";
import { getMonths } from "@/lib/data/program-data";
import { COMPASS_PAGE, MONTH_NAMES, PROGRAM_YEAR, capacity } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { formatMonthDay, now, programMonth } from "@/lib/time";
import type { AssessmentRow } from "@/lib/types";
import { BandLegend, Compass, ScoreList } from "@/components/Compass";
import { CompassRose, Icon } from "@/components/Icons";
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

  const [bp] = await sql<{ pdf_path: string | null; statement: string | null; true_north: string | null; true_north_line: string | null; word: string | null }[]>`
    select pdf_path, statement, true_north, true_north_line, word from blueprints where member_id = ${me.id}`;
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

      <section className="card card--navy statement-card" aria-labelledby="statement">
        <CompassRose />
        <p className="label" id="statement">
          My Becoming Statement
        </p>
        <StatementEditor statement={bp?.statement ?? ""} readOnly={!writable} />
      </section>

      <section className="card" aria-labelledby="compass">
        <div className="section-head">
          <div>
            <p className="label" id="compass" style={{ marginBottom: 6 }}>
              My Becoming Compass
            </p>
            <p className="small" style={{ margin: 0 }}>
              {first
                ? latest
                  ? `The solid shape is ${formatMonthDay(latest.taken_at, tz)}. The dashed line is ${formatMonthDay(first.taken_at, tz)}.`
                  : `From your Personal Capacity Assessment on ${formatMonthDay(first.taken_at, tz)}.`
                : "Drawn from your Personal Capacity Assessment."}
            </p>
          </div>
          {first && pdf && (
            <a className="btn btn--small" href={`${pdf}#page=${COMPASS_PAGE}`} target="_blank" rel="noopener noreferrer">
              <Icon name="open" />
              Open my Compass page
            </a>
          )}
        </div>
        {first ? (
          <div className="compass-layout">
            <div className="compass-figure">
              <Compass scores={scores(latest ?? first)} compare={latest ? scores(first) : null} compareLabel={`your first scores, ${formatMonthDay(first.taken_at, tz)}`} />
              <BandLegend />
            </div>
            <ScoreList
              scores={scores(latest ?? first)}
              compare={latest ? scores(first) : null}
              firstLabel={formatMonthDay(first.taken_at, tz)}
              compareLabel={latest ? formatMonthDay(latest.taken_at, tz) : undefined}
            />
          </div>
        ) : (
          <div className="empty-state">
            <Icon name="blueprint" className="empty-icon" />
            <p style={{ maxWidth: "46ch", margin: 0 }}>
              Your Compass is drawn from your Personal Capacity Assessment. It takes about ten minutes, and there are no wrong answers.
            </p>
            <a className="btn btn--primary" href={`${env.appUrl}/assessment`}>
              Take the assessment
            </a>
            <p className="small" style={{ margin: 0 }}>
              Use the same email you use here, and your scores will appear on this page.
            </p>
          </div>
        )}
      </section>

      <div className="grid grid-3">
        <section className="card card--gold flex-col" aria-labelledby="north">
          <span className="tile-icon tile-icon--light" aria-hidden="true">
            <Icon name="blueprint" />
          </span>
          <p className="label" id="north">
            My true north this year
          </p>
          {north ? (
            <>
              <h2 className="card-title">{north.full}</h2>
              <p style={{ margin: "8px 0 0" }}>{bp?.true_north_line || north.line}</p>
            </>
          ) : (
            <p>Leah will choose this with you when she prepares your Blueprint.</p>
          )}
          {bp?.word && (
            <p className="word-of-year">
              <span className="label">My word for {PROGRAM_YEAR}</span>
              <span className="word-of-year-word">{bp.word}</span>
            </p>
          )}
        </section>

        <section className="card flex-col" aria-labelledby="checkin">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="calendar" />
          </span>
          <p className="label" id="checkin">
            Quarterly check in
          </p>
          {checkInMonth ? (
            <>
              <p style={{ marginTop: 0 }}>
                In {MONTH_NAMES[checkInMonth - 1]}, retake your Capacity Assessment if you&apos;d like. You&apos;ll see your scores side by side, so you can see how far you&apos;ve come.
              </p>
              <div className="push">
                {checkInMonth === month ? (
                  <a className="btn btn--primary" href={`${env.appUrl}/assessment`}>
                    Retake the assessment
                  </a>
                ) : (
                  <RetakeReminder on={me.retake_reminder} monthName={MONTH_NAMES[checkInMonth - 1]} readOnly={!writable} />
                )}
              </div>
            </>
          ) : (
            <p>The check ins for this year are done. Look how far you&apos;ve come.</p>
          )}
        </section>

        <section className="card flex-col" aria-labelledby="whole">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="book" />
          </span>
          <p className="label" id="whole">
            My whole Blueprint
          </p>
          {pdf ? (
            <>
              <p style={{ marginTop: 0 }}>All 65 pages, made for you. Open it on screen or download it to print.</p>
              <div className="row push">
                <a className="btn btn--primary btn--small" href={pdf} target="_blank" rel="noopener noreferrer">
                  <Icon name="open" />
                  Open
                </a>
                <a className="btn btn--small" href={pdfDownload!}>
                  <Icon name="download" />
                  Download
                </a>
              </div>
            </>
          ) : (
            <p style={{ marginTop: 0 }}>Leah is preparing yours now. We&apos;ll email you the moment it&apos;s ready.</p>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="year">
        <p className="label" id="year">
          My year at a glance
        </p>
        <YearStrip months={months} current={month} tz={tz} today={now()} />
      </section>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="pages">
          <p className="label" id="pages">
            My {MONTH_NAMES[month - 1]} pages
          </p>
          <ul className="page-list">
            {thisMonth.blueprint_pages.map((p) => (
              <li key={p.page}>
                {pdf ? (
                  <a href={`${pdf}#page=${p.page}`} target="_blank" rel="noopener noreferrer">
                    <span className="pg-num">{p.page}</span>
                    <span className="pg-title">{p.title}</span>
                    <Icon name="open" />
                  </a>
                ) : (
                  <span>
                    <span className="pg-num">{p.page}</span>
                    <span className="pg-title">{p.title}</span>
                  </span>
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

    </div>
  );
}
