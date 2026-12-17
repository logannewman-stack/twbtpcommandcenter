import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { canWrite, isLeah, requireMember } from "@/lib/auth";
import { markRoomRead, roomItems } from "@/lib/data/rooms";
import { signedUrl } from "@/lib/storage";
import { now } from "@/lib/time";
import { initials } from "@/lib/types";
import { CompassRose } from "@/components/Icons";
import { RoomComposer } from "./RoomForms";
import { RoomView } from "./RoomView";

export const metadata: Metadata = { title: "My Room" };

/** Her own room: what Leah has left for her, what she's working on, and what she's shared back. */
export default async function MyRoomPage() {
  const me = await requireMember({ clients: true });
  if (me.role === "admin") redirect(isLeah(me) ? "/rooms" : "/desk");
  const items = await roomItems(me.id);
  // Read first, then mark: so what's new still shows as new on this visit.
  await markRoomRead(me.id, false);
  const photo = me.photo_path ? await signedUrl(me.photo_path) : null;
  const open = items.filter((i) => i.is_task && !i.done_at).length;
  const writable = canWrite(me);

  return (
    <div className="stack">
      <section className="card card--navy line-hero room-hero">
        <CompassRose />
        <p className="label">My Room</p>
        <h1 className="display">{me.first_name}&rsquo;s Room</h1>
        <p style={{ maxWidth: "54ch", color: "rgba(251,248,242,.82)" }}>
          A room of your own with Leah. Whatever she shares with you lands here: plans, worksheets, videos and things to work on. Answer on
          any of them, add your own work, and tick things done as you go. Only you and Leah can see it.
        </p>
        {items.length > 0 && (
          <p className="room-hero-count">
            {open ? `${open} ${open === 1 ? "thing" : "things"} to work on` : "Nothing waiting on you right now"}
          </p>
        )}
      </section>
      {writable ? (
        <div>
          <RoomComposer herName={me.first_name} leah={false} />
        </div>
      ) : (
        <p className="meta">Your year has wrapped, so your room is here to read and download.</p>
      )}
      <RoomView
        items={items}
        viewerIsLeah={false}
        her={{ id: me.id, first_name: me.first_name, initials: initials(me), photo }}
        now={now()}
        tz={me.time_zone}
        readOnly={!writable}
      />
    </div>
  );
}
