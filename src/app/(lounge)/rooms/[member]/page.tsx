import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLeah } from "@/lib/auth";
import { sql } from "@/lib/db";
import { markRoomRead, roomHolder, roomItems } from "@/lib/data/rooms";
import { levelLabel } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { now, timeAgo } from "@/lib/time";
import { hasPrivateLine, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icons";
import { RoomComposer } from "../../room/RoomForms";
import { RoomView } from "../../room/RoomView";

export const metadata: Metadata = { title: "Her room" };

type Practice = { practice: string | null; city: string | null; state: string | null; years_in_dentistry: number | null };

/** Leah inside one woman's room: everything in it, her practice at a glance, and a way to add more. */
export default async function HerRoomPage({ params }: { params: Promise<{ member: string }> }) {
  const me = await requireLeah();
  const { member } = await params;
  const her = await roomHolder(member);
  if (!her) notFound();
  const items = await roomItems(her.id);
  await markRoomRead(her.id, true);
  const [p] = await sql<Practice[]>`select practice, city, state, years_in_dentistry from profiles where member_id = ${her.id}`;
  const photo = her.photo_path ? await signedUrl(her.photo_path) : null;
  const today = now();
  const open = items.filter((i) => i.is_task && !i.done_at).length;
  const done = items.filter((i) => i.is_task && i.done_at).length;
  const fromHer = items.filter((i) => !i.from_leah).length + items.reduce((n, i) => n + i.replies.filter((r) => !r.from_leah).length, 0);
  const place = [p?.city, p?.state].filter(Boolean).join(", ");

  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/rooms" className="back-link">
          <Icon name="arrow" className="flip" /> All rooms
        </Link>
        <div className="row room-head" style={{ gap: 16, marginTop: 12 }}>
          <Avatar initials={initials(her)} photoUrl={photo} size="lg" />
          <div>
            <h1 className="page-title" style={{ margin: 0 }}>
              {her.first_name}&rsquo;s Room
            </h1>
            <p className="page-lede" style={{ margin: "4px 0 0" }}>
              {her.first_name} {her.last_name}
              {p?.practice ? ` · ${p.practice}` : ""}
              {place ? ` · ${place}` : ""}
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-main-side">
        <div className="stack">
          <div>
            <RoomComposer memberId={her.id} herName={her.first_name} leah herInvited={her.status === "invited"} />
          </div>
          <RoomView
            items={items}
            viewerIsLeah
            her={{ id: her.id, first_name: her.first_name, initials: initials(her), photo }}
            now={today}
            tz={me.time_zone}
            readOnly={false}
          />
        </div>

        <aside className="stack">
          <section className="card" aria-labelledby="her-practice">
            <p className="label" id="her-practice">
              Her practice
            </p>
            <dl className="room-facts">
              <div>
                <dt>Practice</dt>
                <dd>{p?.practice || "Not filled in yet"}</dd>
              </div>
              {place && (
                <div>
                  <dt>Where</dt>
                  <dd>{place}</dd>
                </div>
              )}
              {p?.years_in_dentistry != null && (
                <div>
                  <dt>In dentistry</dt>
                  <dd>
                    {p.years_in_dentistry} {p.years_in_dentistry === 1 ? "year" : "years"}
                  </dd>
                </div>
              )}
              <div>
                <dt>With you</dt>
                <dd>{her.role === "member" ? levelLabel(her.level) : her.coaching ? "Coaching one on one" : "Courses"}</dd>
              </div>
              <div>
                <dt>Last in</dt>
                <dd>{her.status === "invited" ? "Hasn't come in yet" : her.last_seen_at ? timeAgo(her.last_seen_at, today, me.time_zone) : "Not yet"}</dd>
              </div>
            </dl>
          </section>
          <section className="card" aria-labelledby="her-work">
            <p className="label" id="her-work">
              Her work here
            </p>
            <dl className="room-facts">
              <div>
                <dt>To work on</dt>
                <dd>{open}</dd>
              </div>
              <div>
                <dt>Done</dt>
                <dd>{done}</dd>
              </div>
              <div>
                <dt>From her</dt>
                <dd>{fromHer}</dd>
              </div>
            </dl>
          </section>
          <nav className="card stack-xs" aria-label={`More about ${her.first_name}`}>
            {her.role === "member" && (
              <>
                <Link className="btn btn--small" href={`/desk/women/${her.id}`}>
                  <Icon name="progress" /> Her year
                </Link>
                <Link className="btn btn--small" href={`/meet/${her.id}`}>
                  <Icon name="me" /> Her Get to Know Me
                </Link>
              </>
            )}
            {hasPrivateLine(her) && (
              <Link className="btn btn--small" href={`/private/${her.id}`}>
                <Icon name="letter" /> Your private line
              </Link>
            )}
          </nav>
        </aside>
      </div>
    </div>
  );
}
