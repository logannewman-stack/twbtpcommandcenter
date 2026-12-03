import Link from "next/link";
import { askMeAbout } from "@/lib/data/profiles";
import { questionForWeek } from "@/lib/data/program-data";
import { buddiesOf, notesBetween } from "@/lib/data/table";
import { seasonOf } from "@/lib/program";
import { mondayOf, now, programMonth, timeAgo } from "@/lib/time";
import type { Member } from "@/lib/types";
import { SendNote } from "@/components/SendNote";

export async function TableSide({ me }: { me: Member }) {
  const today = now();
  const season = seasonOf(programMonth(today, me.time_zone));
  const question = await questionForWeek(mondayOf(today, me.time_zone));
  const buddies = await buddiesOf(me.id, season);
  const notes = await notesBetween(me.id, buddies.map((b) => b.id));
  const asks = await askMeAbout();
  const names = buddies.map((b) => `${b.first_name}${b.city ? ` in ${b.city}` : ""}`);

  return (
    <aside className="stack" aria-label="This week at the Table">
      {question && (
        <section className="card card--navy" aria-labelledby="question">
          <p className="label" id="question">
            This week&apos;s question from Leah
          </p>
          <p className="quote">{question}</p>
        </section>
      )}

      <section className="card" id="buddy" aria-labelledby="buddy-title" style={{ scrollMarginTop: 20 }}>
        <p className="label" id="buddy-title">
          Your Becoming Buddy
        </p>
        {buddies.length ? (
          <div className="stack-sm">
            <p>
              This season you&apos;re paired with {names.join(" and ")}. One quick note a week is plenty.
            </p>
            {notes.length > 0 && (
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack-sm">
                {notes.map((n) => (
                  <li key={n.id} className="small" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 10 }}>
                    <strong style={{ color: "var(--navy)" }}>{n.from_member === me.id ? "You" : n.first_name}</strong> · {timeAgo(n.created_at, today, me.time_zone)}
                    <br />
                    {n.body}
                  </li>
                ))}
              </ul>
            )}
            {me.status !== "alumna" &&
              buddies.map((b) => (
                <details key={b.id} className="disclosure">
                  <summary className="btn btn--primary btn--small">Message {b.first_name}</summary>
                  <div style={{ marginTop: 10 }}>
                    <SendNote toId={b.id} toName={b.first_name} />
                  </div>
                </details>
              ))}
          </div>
        ) : (
          <p className="small">Leah pairs new Buddies at the start of each season. Yours is coming soon.</p>
        )}
      </section>

      <section className="card" aria-labelledby="ask">
        <p className="label" id="ask">
          Ask me about
        </p>
        {asks.length ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack-sm">
            {asks.map((a) => (
              <li key={a.member_id}>
                <Link href={`/meet/${a.member_id}`} style={{ fontWeight: 600 }}>
                  {a.first_name}
                </Link>
                : {a.ask}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small">
            What could you help another owner with? <Link href="/me">Add it to your answers.</Link>
          </p>
        )}
      </section>
    </aside>
  );
}
