import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLeah, requireAdmin } from "@/lib/auth";
import { getMonths } from "@/lib/data/program-data";
import { womanYear } from "@/lib/data/progress";
import { levelLabel, seasonOf } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { formatMonthDay, now, programMonth } from "@/lib/time";
import { initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icons";
import { YearView } from "@/components/YearView";

export const metadata: Metadata = { title: "Her year" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function HerYearPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const tz = me.time_zone;
  const today = now();
  const month = programMonth(today, tz);
  const year = await womanYear(id, isLeah(me) ? "leah" : "team", seasonOf(month));
  if (!year) notFound();
  const months = await getMonths();
  const s = year.summary;
  const photo = s.photo_path ? await signedUrl(s.photo_path) : null;
  const photos = Object.fromEntries(await Promise.all(year.recentWall.map(async (w) => [w.id, w.photoPath ? await signedUrl(w.photoPath) : null] as const)));

  return (
    <div className="stack">
      <header className="page-head her-head">
        <Link href="/desk/women" className="back-link">
          <Icon name="arrow" className="flip" /> Everyone&apos;s year
        </Link>
        <div className="her-id">
          <Avatar initials={initials(s)} photoUrl={photo} size="xl" tint={s.first_name} />
          <div>
            <p className="label" style={{ marginBottom: 8 }}>
              {levelLabel(s.level)}
            </p>
            <h1 className="page-title">
              {s.first_name}&apos;s <em>year</em>.
            </h1>
            <p className="page-lede" style={{ marginTop: 10 }}>
              {[s.honorific, s.first_name, s.last_name].filter(Boolean).join(" ")} · joined {formatMonthDay(s.joined_at, tz)}
              {s.status !== "active" ? ` · ${{ invited: "invited, not in yet", paused: "paused", alumna: "alumna" }[s.status] ?? s.status}` : ""}
            </p>
          </div>
        </div>
        <div className="row" style={{ gap: 10, marginTop: 18 }}>
          <Link className="btn btn--primary" href={`/meet/${s.id}#note`}>
            <Icon name="mail" />
            Send her a note
          </Link>
          <Link className="btn" href={`/meet/${s.id}`}>
            Her Get to Know Me
          </Link>
          {isLeah(me) && (
            <Link className="btn" href={`/rooms/${s.id}`}>
              <Icon name="room" />
              Her room
            </Link>
          )}
          {s.level === "concierge" && isLeah(me) && (
            <Link className="btn" href={`/private/${s.id}`}>
              <Icon name="letter" />
              Your private line
            </Link>
          )}
        </div>
      </header>

      <YearView year={year} months={months} current={month} today={today} tz={tz} photos={photos} />

      <p className="meta small" style={{ margin: 0 }}>
        Only you and your team see this page. Notes {s.first_name} keeps to herself are not shown here, or anywhere but her own Blueprint.
      </p>
    </div>
  );
}
