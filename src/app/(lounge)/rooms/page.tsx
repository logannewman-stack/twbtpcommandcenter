import type { Metadata } from "next";
import Link from "next/link";
import { requireLeah } from "@/lib/auth";
import { allRooms, roomHolderList } from "@/lib/data/rooms";
import { levelLabel } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { now, timeAgo } from "@/lib/time";
import { initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { RoomComposer } from "../room/RoomForms";

export const metadata: Metadata = { title: "Rooms" };

/** Leah's way in to every woman's room: who's added something, and how her work is going. */
export default async function RoomsPage() {
  const me = await requireLeah();
  const [rooms, holders] = await Promise.all([allRooms(), roomHolderList()]);
  const choices = holders.map((h) => ({ id: h.id, name: `${h.first_name} ${h.last_name}`, lounge: h.role === "member", invited: h.status === "invited" }));
  const photos = await Promise.all(rooms.map((r) => (r.photo_path ? signedUrl(r.photo_path) : null)));
  const today = now();
  const lounge = rooms.filter((r) => r.role === "member");
  const clients = rooms.filter((r) => r.role === "client");

  const list = (rs: typeof rooms, offset: number) => (
    <ul className="lines">
      {rs.map((r, k) => {
        const i = offset + k;
        const tasks = r.open_tasks + r.done_tasks;
        return (
          <li key={r.id}>
            <Link href={`/rooms/${r.id}`} className="line-row">
              <Avatar initials={initials(r)} photoUrl={photos[i]} />
              <span className="line-main">
                <strong>
                  {r.first_name} {r.last_name}
                  {r.status === "invited" && <span className="tag line-kind">Not in yet</span>}
                </strong>
                <span className="meta">
                  {[r.practice, r.role === "member" ? levelLabel(r.level, true) : r.coaching ? "Coaching" : "Courses"].filter(Boolean).join(" · ")}
                </span>
                <span className="meta small">
                  {r.items === 0
                    ? "Empty so far"
                    : `${r.items} ${r.items === 1 ? "thing" : "things"}${tasks ? ` · ${r.done_tasks} of ${tasks} done` : ""}`}
                </span>
              </span>
              <span className="line-side">
                {r.last_at && <span className="meta small">{timeAgo(r.last_at, today, me.time_zone)}</span>}
                {r.unread > 0 && <span className="tag tag--navy">{r.unread} new</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">Rooms</p>
        <h1 className="page-title">
          A room for <em>each of them.</em>
        </h1>
        <p className="page-lede">
          Every woman has her own room with you. Add a plan, a worksheet, a video or something for her to work on; she answers, adds her
          own work, and ticks things done. Only you and she can see her room: not your team, not the other women.
        </p>
      </header>
      {choices.length > 0 && (
        <section className="stack-xs" aria-label="Share with several women">
          <div>
            <RoomComposer herName="" leah choose={choices} />
          </div>
          <p className="meta small" style={{ margin: 0 }}>
            A PDF, a worksheet or a video for several women at once: upload it one time and it lands in each room you choose. For one
            woman, open her room below.
          </p>
        </section>
      )}
      <section className="card" aria-label="The Owners' Lounge">
        <p className="label">The Owners&rsquo; Lounge</p>
        {lounge.length ? list(lounge, 0) : <p className="empty">Rooms appear here as you add women under People and invitations.</p>}
      </section>
      {clients.length > 0 && (
        <section className="card" aria-label="Coaching and courses">
          <p className="label">Coaching and courses</p>
          {list(clients, lounge.length)}
        </section>
      )}
    </div>
  );
}
