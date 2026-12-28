import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getMonths } from "@/lib/data/program-data";
import { weeksBefore } from "@/lib/data/weekly";
import { MONTH_NAMES } from "@/lib/program";
import { formatIsoDay, now, weekOf } from "@/lib/time";
import { weekMonth } from "@/lib/weekly";
import { Icon } from "@/components/Icons";
import { WeekCard } from "@/components/WeekCard";

export const metadata: Metadata = { title: "Past weeks" };

/** Every earlier week's note from Leah, newest first. This week's is on Welcome; a week still to come is never here. */
export default async function PastWeeksPage() {
  const me = await requireMember();
  const weeks = await weeksBefore(weekOf(now(), me.time_zone));
  const months = await getMonths();
  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/" className="back-link">
          <Icon name="arrow" className="flip" /> Welcome
        </Link>
        <p className="label" style={{ marginTop: 6 }}>
          This Week from Leah
        </p>
        <h1 className="page-title">Past weeks.</h1>
        <p className="page-lede">Each Monday&apos;s note stays here, newest first. Read back whenever you like. Nothing here is due.</p>
      </header>
      {weeks.length ? (
        weeks.map((w, i) => {
          const month = weekMonth(w);
          const newMonth = i === 0 || weekMonth(weeks[i - 1]) !== month;
          return (
            <div key={w.week_of} className="stack" id={`week-${w.week_of}`} style={{ scrollMarginTop: 20 }}>
              {newMonth && <h2 className="weeks-month">{MONTH_NAMES[month - 1]}</h2>}
              <WeekCard week={w} name={`Week of ${formatIsoDay(w.week_of)}`} id={`week-name-${w.week_of}`} monthTheme={months.find((m) => m.month === month)?.theme} asked />
            </div>
          );
        })
      ) : (
        <p className="empty">Nothing here yet. Each week&apos;s note moves here when the next one arrives on Monday morning.</p>
      )}
    </div>
  );
}
