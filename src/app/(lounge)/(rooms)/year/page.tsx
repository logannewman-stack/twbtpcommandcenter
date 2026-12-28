import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { getMonths } from "@/lib/data/program-data";
import { settledIn, womanYear } from "@/lib/data/progress";
import { MONTH_NAMES, seasonOf } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { now, programMonth } from "@/lib/time";
import { YearView } from "@/components/YearView";

export const metadata: Metadata = { title: "My Year" };

export default async function MyYearPage() {
  const me = await requireMember();
  // Leah's view of everyone lives in Leah's Desk.
  if (me.role === "admin") redirect("/desk/women");
  const tz = me.time_zone;
  const today = now();
  const month = programMonth(today, tz);
  const year = await womanYear(me.id, "self", seasonOf(month));
  if (!year) redirect("/");
  const months = await getMonths();
  const photos = Object.fromEntries(await Promise.all(year.recentWall.map(async (w) => [w.id, w.photoPath ? await signedUrl(w.photoPath) : null] as const)));

  const s = year.summary;
  const chosen = Object.keys(s.oneThings).filter((k) => Number(k) <= month).length;
  const book = s.bookMonths.filter((m) => m <= month).length;
  const settled = settledIn(s.steps);
  // Only what is there: her first week should not open with a row of zeros.
  const pieces = [
    chosen > 0 && `${chosen} of ${month} ${month === 1 ? "month" : "months"} with a one thing`,
    book > 0 && `${book} with Book Club`,
    settled > 0 && `${settled} of 3 first steps`,
  ].filter(Boolean);

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">My Year · {MONTH_NAMES[month - 1]}</p>
        <h1 className="page-title">
          Your year, <em>so far</em>.
        </h1>
        <p className="page-lede">
          What you&apos;ve chosen, read and shared, month by month. There&apos;s no score to keep here, only a record of you showing up for
          yourself.
        </p>
        {pieces.length > 0 && <p className="yr-sum">{pieces.join(" · ")}</p>}
      </header>

      <YearView year={year} months={months} current={month} today={today} tz={tz} photos={photos} />

      <p className="meta small" style={{ margin: 0 }}>
        Leah sees how your year is going so she can care for you well. Notes you keep to yourself stay yours: she sees only the ones you
        share. <Link href="/privacy">Your privacy, in plain words</Link>.
      </p>
    </div>
  );
}
