import { MONTH_NAMES } from "@/lib/program";
import { formatMonthDay } from "@/lib/time";
import type { MonthRow } from "@/lib/types";
import { Icon } from "./Icons";

/** Twelve months: past months soft gold, this month navy, future months white. Replays appear on past months. */
export function YearStrip({ months, current, tz, showBooks = false, today }: { months: MonthRow[]; current: number; tz: string; showBooks?: boolean; today?: Date }) {
  return (
    <ol className="year-strip" style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {months.map((m) => {
        const state = m.month < current ? "past" : m.month === current ? "now" : "future";
        const ended = today ? m.session_at.getTime() + m.session_minutes * 60_000 <= today.getTime() : state === "past";
        return (
          <li key={m.month} className={`month-tile${state === "past" ? " month-tile--past" : state === "now" ? " month-tile--now" : ""}`} aria-current={state === "now" ? "date" : undefined}>
            <div className="m">{MONTH_NAMES[m.month - 1]}</div>
            <div className="t">{m.theme}</div>
            <div className="d">
              {formatMonthDay(m.session_at, tz)}
              {showBooks && m.book ? ` · ${m.book}` : ""}
            </div>
            {ended && m.replay_link && (
              <a className="tile-replay" href={m.replay_link} target="_blank" rel="noopener noreferrer" aria-label={`Watch the ${MONTH_NAMES[m.month - 1]} gathering again`}>
                <Icon name="play" />
                Replay
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}
