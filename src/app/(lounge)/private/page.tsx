import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { canWrite, homeFor, isLeah, requireMember } from "@/lib/auth";
import { getSetting } from "@/lib/data/program-data";
import { allLines, markRead, thread } from "@/lib/data/private-line";
import { signedUrl } from "@/lib/storage";
import { now, timeAgo } from "@/lib/time";
import { hasPrivateLine, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { CompassRose } from "@/components/Icons";
import { saveLineNote } from "@/app/actions/private";
import { DeskForm } from "../desk/DeskForm";
import { LineComposer } from "./LineComposer";
import { Thread } from "./Thread";

export const metadata: Metadata = { title: "Private line" };

const DEFAULT_NOTE = "Leah reads every note herself and replies within two working days.";

export default async function PrivatePage() {
  const me = await requireMember({ clients: true });
  const note = await getSetting<string>("private_line_note", DEFAULT_NOTE);
  const today = now();
  if (me.role === "admin" && !isLeah(me)) redirect("/desk");

  if (me.role === "admin") {
    const lines = await allLines();
    const photos = await Promise.all(lines.map((l) => (l.photo_path ? signedUrl(l.photo_path) : null)));
    return (
      <div className="stack">
        <header className="page-head">
          <p className="label">Private lines</p>
          <h1 className="page-title">
            Just you and <em>each of them.</em>
          </h1>
          <p className="page-lede">
            The Concierge Year and everyone you coach one on one have a private line to you. Only you and each of them can read it. Turn
            coaching on for anyone under People and invitations.
          </p>
        </header>
        <div className="grid grid-main-side">
          <section className="card" aria-label="Lines">
            {lines.length ? (
              <ul className="lines">
                {lines.map((l, i) => (
                  <li key={l.id}>
                    <Link href={`/private/${l.id}`} className="line-row">
                      <Avatar initials={initials(l)} photoUrl={photos[i]} />
                      <span className="line-main">
                        <strong>
                          {l.first_name} {l.last_name}
                          {l.coaching && <span className="tag tag--gold line-kind">Coaching</span>}
                        </strong>
                        <span className="meta">
                          {l.last_body ? `${l.last_from_leah ? "You: " : ""}${l.last_body.replace(/\s+/g, " ").slice(0, 90)}` : "No notes yet"}
                        </span>
                      </span>
                      <span className="line-side">
                        {l.last_at && <span className="meta small">{timeAgo(l.last_at, today, me.time_zone)}</span>}
                        {l.unread > 0 && <span className="tag tag--navy">{l.unread} new</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty">No private lines yet. The Concierge Year and your coaching clients each get one.</p>
            )}
          </section>
          <section className="card" aria-labelledby="promise">
            <p className="label" id="promise">
              What they see
            </p>
            <DeskForm action={saveLineNote} submit="Save">
              <label className="field">
                <span>Your reply promise</span>
                <small>Shown at the top of each private line.</small>
                <textarea name="note" rows={3} maxLength={300} defaultValue={note} />
              </label>
            </DeskForm>
          </section>
        </div>
      </div>
    );
  }

  if (!hasPrivateLine(me)) redirect(homeFor(me));
  const messages = await thread(me.id);
  await markRead(me.id, false);
  const photo = me.photo_path ? await signedUrl(me.photo_path) : null;

  return (
    <div className="stack">
      <section className="card card--navy line-hero">
        <CompassRose />
        <p className="label">My line to Leah</p>
        <h1 className="display">Just you and Leah.</h1>
        <p style={{ maxWidth: "52ch", color: "rgba(251,248,242,.82)" }}>
          {me.coaching ? "Part of your coaching with Leah." : "Part of your Concierge Year."} Bring a decision, a win, a hard day or a question you&apos;d rather not ask {me.role === "client" ? "anyone else" : "the group"}. {note}
        </p>
      </section>
      <section className="card line-card" aria-label="Your notes with Leah">
        <Thread messages={messages} viewerIsLeah={false} herName={me.first_name} herInitials={initials(me)} herPhoto={photo} now={today} tz={me.time_zone} />
        <LineComposer to="Leah" readOnly={!canWrite(me)} />
      </section>
    </div>
  );
}
