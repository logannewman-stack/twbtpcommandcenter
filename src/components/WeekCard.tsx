import type { ReactNode } from "react";
import type { WeekRow } from "@/lib/data/weekly";
import { curly } from "@/lib/typeset";
import { paragraphs, weekLabel } from "@/lib/weekly";

/**
 * One week from Leah: the small label, her title and note, one thing to try, and her line.
 * Used for this week on Welcome and for each earlier week under Past weeks. Nothing here is a task:
 * no due date, no box to tick, nothing counted.
 */
export function WeekCard({
  week,
  name,
  id,
  monthTheme,
  gathering,
  asked = false,
  children,
}: {
  week: WeekRow;
  /** The card's own name: "This Week from Leah", or "Week of January 4" for an earlier week. */
  name: string;
  id: string;
  /** The month's theme, for a week that has none of its own. */
  monthTheme?: string | null;
  /** On a session week: the gathering, under the note. */
  gathering?: ReactNode;
  /** For an earlier week: also show what was asked at the Table. */
  asked?: boolean;
  /** Links under the card. */
  children?: ReactNode;
}) {
  return (
    <section className="card week-card" aria-labelledby={id}>
      <div className="week-top">
        <p className="label week-name" id={id}>
          {name}
        </p>
        <p className="label week-kicker">{weekLabel(week, monthTheme)}</p>
      </div>
      {week.title && <h2 className="card-title">{curly(week.title)}</h2>}
      <div className="week-note">
        {paragraphs(week.note ?? "").map((p, i) => (
          <p key={i}>{curly(p)}</p>
        ))}
      </div>
      {gathering}
      {week.one_thing && (
        <div className="week-one">
          <p className="week-small-label">One thing, if you&apos;d like</p>
          <p>{curly(week.one_thing)}</p>
        </div>
      )}
      {asked && week.body && (
        <div className="week-asked">
          <p className="week-small-label">Asked at the Table that week</p>
          <p>{curly(week.body)}</p>
        </div>
      )}
      {week.line && <p className="quote week-line">{curly(week.line)}</p>}
      {children}
    </section>
  );
}
