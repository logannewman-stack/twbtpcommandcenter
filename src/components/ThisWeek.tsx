import Link from "next/link";
import type { WeekRow } from "@/lib/data/weekly";
import { formatDayLong, formatTimeRange } from "@/lib/time";
import { curly } from "@/lib/typeset";
import { JoinButton } from "@/app/(lounge)/(rooms)/JoinButton";
import { Icon } from "@/components/Icons";
import { WeekCard } from "@/components/WeekCard";

/**
 * This Week from Leah as it stands on Welcome: the card, the gathering under the note on a session
 * week, and the links under the card. Welcome shows it to each woman for the week she is in.
 * Leah's Desk shows the very same thing for any week, so what Leah proofs there is what they get.
 */
export function ThisWeek({
  week,
  monthTheme,
  tz,
  gathering,
  joinLink,
  blueprintHref,
  bookClub,
  bookIsThisMonth = true,
  earlierWeeks,
}: {
  week: WeekRow;
  /** The theme of the week's month, for a week that has none of its own. */
  monthTheme?: string | null;
  /** The time zone the gathering is told in: her own. */
  tz: string;
  /** The session that falls in this week, while it is still ahead of her or under way. */
  gathering: { session_at: Date; session_minutes: number } | null;
  joinLink: string | null;
  /** Her own Blueprint, open at this month's pages. Without one, the link goes to the Blueprint room. */
  blueprintHref: string | null;
  /** She said yes to Book Club, so the month's book is hers to see. */
  bookClub: boolean;
  /** The week's month is the month she is in. The last days of a week can fall in the next one. */
  bookIsThisMonth?: boolean;
  /** There is at least one earlier week to read back. */
  earlierWeeks: boolean;
}) {
  const blueprint = week.blueprint_pages ? (
    <>
      <Icon name="blueprint" />
      <span>
        <strong>In your Blueprint</strong>
        {curly(week.blueprint_pages)}
      </span>
    </>
  ) : null;
  const showBook = Boolean(week.book) && bookClub;
  return (
    <WeekCard
      week={week}
      name="This Week from Leah"
      id="this-week"
      monthTheme={monthTheme}
      gathering={
        gathering || week.session ? (
          <>
            {gathering && (
              <div className="week-gathering">
                <p className="label">We gather this week</p>
                <p className="week-gathering-when">
                  {formatDayLong(gathering.session_at, tz)}, {formatTimeRange(gathering.session_at, gathering.session_minutes, tz).replace(/^Noon/, "noon")}
                </p>
                <JoinButton startsAt={gathering.session_at.toISOString()} minutes={gathering.session_minutes} link={joinLink} />
              </div>
            )}
            {/* Another gathering Leah wrote in for the week, as she wrote it. It has no button to join. */}
            {week.session && (
              <div className="week-gathering">
                <p className="label">Also this week</p>
                <p className="week-gathering-when">{curly(week.session)}</p>
              </div>
            )}
          </>
        ) : null
      }
    >
      {(blueprint || showBook || earlierWeeks) && (
        <ul className="week-links">
          {blueprint && (
            <li>
              {blueprintHref ? (
                <a href={blueprintHref} target="_blank" rel="noopener noreferrer">
                  {blueprint}
                </a>
              ) : (
                <Link href="/blueprint">{blueprint}</Link>
              )}
            </li>
          )}
          {showBook && (
            <li>
              <Link href="/book-club">
                <Icon name="book" />
                <span>
                  <strong>{bookIsThisMonth ? "Book Club this month" : "Book Club"}</strong>
                  {curly(week.book!)}
                </span>
              </Link>
            </li>
          )}
          {earlierWeeks && (
            <li>
              <Link href="/weeks">
                <Icon name="year" />
                <span>
                  <strong>Past weeks</strong>
                  Read an earlier note again
                </span>
              </Link>
            </li>
          )}
        </ul>
      )}
    </WeekCard>
  );
}
