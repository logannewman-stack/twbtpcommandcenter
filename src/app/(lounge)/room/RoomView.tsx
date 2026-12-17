import type { RoomItem } from "@/lib/data/rooms";
import { signedUrl } from "@/lib/storage";
import { timeAgo } from "@/lib/time";
import { videoEmbed } from "@/lib/video";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icons";
import { Prose } from "@/components/Prose";
import { DoneBox, EditItem, RemoveItem, ReplyForm } from "./RoomForms";

type Her = { id: string; first_name: string; initials: string; photo: string | null };

const HOURS = 6 * 3600;

async function fileLink(path: string | null, name: string | null): Promise<{ href: string; name: string; ext: string; image: boolean } | null> {
  if (!path) return null;
  const ext = (path.split(".").pop() ?? "").toLowerCase();
  const image = ["jpg", "jpeg", "png", "gif", "webp"].includes(ext);
  const label = name || "File";
  const download = label.toLowerCase().endsWith(`.${ext}`) ? label : `${label}.${ext}`;
  return { href: await signedUrl(path, { expiresIn: HOURS, download: image ? undefined : download }), name: label, ext: ext.toUpperCase(), image };
}

function FileChip({ f }: { f: { href: string; name: string; ext: string; image: boolean } }) {
  if (f.image) {
    return (
      <a href={f.href} target="_blank" rel="noopener noreferrer" className="room-image">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={f.href} alt={f.name} loading="lazy" />
      </a>
    );
  }
  return (
    <a href={f.href} className="room-attach" target="_blank" rel="noopener noreferrer">
      <Icon name="download" />
      <span className="room-attach-name">{f.name}</span>
      <span className="tag">{f.ext}</span>
    </a>
  );
}

/**
 * Everything in one woman's room, as she sees it or as Leah sees it. Things to work on sit at the
 * top with a Done box; everything else follows, newest first.
 */
export async function RoomView({ items, viewerIsLeah, her, now, tz, readOnly }: { items: RoomItem[]; viewerIsLeah: boolean; her: Her; now: Date; tz: string; readOnly: boolean }) {
  const files = await Promise.all(
    items.map(async (i) => ({
      item: (await Promise.all(i.files.map((x) => fileLink(x.file_path, x.file_name)))).filter((x) => x !== null),
      replies: await Promise.all(i.replies.map((r) => fileLink(r.file_path, r.file_name))),
    })),
  );
  const open = items.filter((i) => i.is_task && !i.done_at);
  const rest = items.filter((i) => !(i.is_task && !i.done_at));
  const to = viewerIsLeah ? her.first_name : "Leah";
  const name = (fromLeah: boolean) => (fromLeah ? (viewerIsLeah ? "You" : "Leah") : viewerIsLeah ? her.first_name : "You");
  const avatar = (fromLeah: boolean) =>
    fromLeah ? (
      <span className="avatar avatar--gold avatar--sm" aria-hidden="true">
        LR
      </span>
    ) : (
      <Avatar initials={her.initials} photoUrl={her.photo} size="sm" />
    );

  const renderItem = (i: RoomItem) => {
    const idx = items.indexOf(i);
    const f = files[idx];
    const embed = videoEmbed(i.link);
    const mine = i.from_leah === viewerIsLeah;
    const fresh = !mine && !i.read_at;
    return (
      <li key={i.id} id={`item-${i.id}`} className={`room-item${i.is_task ? " room-item--task" : ""}${i.done_at ? " is-done" : ""}${i.from_leah ? " room-item--leah" : ""}`}>
        <div className="room-item-head">
          {avatar(i.from_leah)}
          <span className="room-item-who">
            <strong>{name(i.from_leah)}</strong>
            <span className="meta"> · {timeAgo(i.created_at, now, tz)}</span>
            {i.is_task && <span className={`tag ${i.done_at ? "tag--navy" : "tag--gold"}`}>{i.done_at ? `Done ${timeAgo(i.done_at, now, tz)}` : "To work on"}</span>}
            {fresh && <span className="tag tag--navy">New</span>}
          </span>
          {i.is_task && <DoneBox itemId={i.id} done={!!i.done_at} title={i.title} disabled={readOnly} />}
        </div>
        <h3 className="room-item-title">{i.title}</h3>
        {i.body && <Prose text={i.body} className="prose room-item-body" />}
        {embed ? (
          <div className="lesson-video room-video">
            <iframe src={embed.src} title={`${i.title} (${embed.provider})`} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen loading="lazy" />
          </div>
        ) : i.link ? (
          <a href={i.link} className="room-attach" target="_blank" rel="noopener noreferrer">
            <Icon name="open" />
            <span className="room-attach-name">{i.link.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 70)}</span>
          </a>
        ) : null}
        {f.item.length > 0 && (
          <div className="room-files">
            {f.item.map((x, k) => (
              <FileChip key={k} f={x} />
            ))}
          </div>
        )}

        {i.replies.length > 0 && (
          <ol className="room-replies" aria-label="Answers">
            {i.replies.map((r, j) => (
              <li key={r.id} className={`room-reply${r.from_leah ? " room-reply--leah" : ""}`}>
                <div className="room-item-head">
                  {avatar(r.from_leah)}
                  <span className="room-item-who">
                    <strong>{name(r.from_leah)}</strong>
                    <span className="meta"> · {timeAgo(r.created_at, now, tz)}</span>
                    {r.from_leah !== viewerIsLeah && !r.read_at && <span className="tag tag--navy">New</span>}
                  </span>
                </div>
                {r.body && <p className="letter-body">{r.body}</p>}
                {f.replies[j] && <FileChip f={f.replies[j]!} />}
              </li>
            ))}
          </ol>
        )}

        {!readOnly && (
          <div className="room-item-actions">
            <ReplyForm itemId={i.id} memberId={viewerIsLeah ? her.id : undefined} to={to} />
            {mine && <EditItem item={i} leah={viewerIsLeah} />}
            {(viewerIsLeah || mine) && <RemoveItem itemId={i.id} />}
          </div>
        )}
      </li>
    );
  };

  if (!items.length) {
    return (
      <div className="empty-state">
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
          <path d="M18 56V12a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v44" />
          <path d="M10 56h44" />
          <circle cx="39" cy="34" r="1.6" />
        </svg>
        <p className="empty">
          {viewerIsLeah
            ? `${her.first_name}'s room is ready for you. Add a plan, a worksheet, a video or something for her to work on, and she'll find it here.`
            : "Your room is ready. Whatever Leah shares with you lands here, and anything you add, only Leah sees."}
        </p>
      </div>
    );
  }

  return (
    <div className="stack">
      {open.length > 0 && (
        <section aria-labelledby="room-open">
          <h2 className="room-section" id="room-open">
            {viewerIsLeah ? `For ${her.first_name} to work on` : "To work on"}
          </h2>
          <ol className="room-items">{open.map(renderItem)}</ol>
        </section>
      )}
      {rest.length > 0 && (
        <section aria-labelledby="room-rest">
          <h2 className="room-section" id="room-rest">
            {open.length ? "Everything else" : viewerIsLeah ? `In ${her.first_name}'s room` : "In your room"}
          </h2>
          <ol className="room-items">{rest.map(renderItem)}</ol>
        </section>
      )}
    </div>
  );
}
