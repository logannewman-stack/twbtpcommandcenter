import type { PrivateMessage } from "@/lib/data/private-line";
import { timeAgo } from "@/lib/time";
import { Avatar } from "@/components/Avatar";

/** A quiet run of letters between one woman and Leah. */
export function Thread({
  messages,
  viewerIsLeah,
  herName,
  herInitials,
  herPhoto,
  now,
  tz,
}: {
  messages: PrivateMessage[];
  viewerIsLeah: boolean;
  herName: string;
  herInitials: string;
  herPhoto: string | null;
  now: Date;
  tz: string;
}) {
  if (!messages.length) {
    return (
      <div className="empty-state">
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
          <path d="M10 22 32 8l22 14v28a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" />
          <path d="m10 22 22 16 22-16" />
        </svg>
        <p className="empty">{viewerIsLeah ? `Nothing on ${herName}'s line yet.` : "Your line is open. Write whenever something's on your heart or your mind."}</p>
      </div>
    );
  }
  return (
    <ol className="letters" aria-label="Messages">
      {messages.map((m) => {
        const mine = m.from_leah === viewerIsLeah;
        return (
          <li key={m.id} className={`letter${mine ? " letter--mine" : ""}${m.from_leah ? " letter--leah" : ""}`}>
            <div className="letter-head">
              {m.from_leah ? (
                <span className="avatar avatar--gold avatar--sm" aria-hidden="true">
                  LR
                </span>
              ) : (
                <Avatar initials={herInitials} photoUrl={herPhoto} size="sm" />
              )}
              <span>
                <strong>{m.from_leah ? (viewerIsLeah ? "You" : "Leah") : viewerIsLeah ? herName : "You"}</strong>
                <span className="meta"> · {timeAgo(m.created_at, now, tz)}</span>
              </span>
            </div>
            <p className="letter-body">{m.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
