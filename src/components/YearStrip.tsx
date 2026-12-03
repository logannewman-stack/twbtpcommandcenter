import { MONTH_NAMES } from "@/lib/program";
import { formatMonthDay } from "@/lib/time";
import type { MonthRow } from "@/lib/types";

/** Twelve months: past months soft gold, this month navy, future months white. */
export function YearStrip({ months, current, tz, showBooks = false }: { months: MonthRow[]; current: number; tz: string; showBooks?: boolean }) {
  return (
    <ol className="year-strip" style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {months.map((m) => {
        const state = m.month < current ? "past" : m.month === current ? "now" : "future";
        return (
          <li key={m.month} className={`month-tile${state === "past" ? " month-tile--past" : state === "now" ? " month-tile--now" : ""}`} aria-current={state === "now" ? "date" : undefined}>
            <div className="m">{MONTH_NAMES[m.month - 1]}</div>
            <div className="t">{m.theme}</div>
            <div className="d">
              {formatMonthDay(m.session_at, tz)}
              {showBooks && m.book ? ` · ${m.book}` : ""}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
