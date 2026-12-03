/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { PostWithUrls } from "@/lib/data/table";
import { timeAgo } from "@/lib/time";
import { Avatar } from "@/components/Avatar";
import { ReactionButton } from "./ReactionButton";
import { ModActions, OwnerActions } from "./ItemActions";

export function PostCard({ post, now, tz, readOnly, full = false }: { post: PostWithUrls; now: Date; tz: string; readOnly?: boolean; full?: boolean }) {
  return (
    <article className="card post" aria-label={`${post.authorLabel} in ${post.roomName}`} style={post.hidden ? { opacity: 0.6 } : undefined}>
      <div className="post-head">
        {post.author ? (
          <Avatar initials={post.author.initials} photoUrl={post.authorPhotoUrl} />
        ) : (
          <span className="avatar avatar--anon" aria-hidden="true" />
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, color: "var(--navy)" }}>{post.authorLabel}</div>
          <div className="meta small">
            {post.roomName} · {timeAgo(post.createdAt, now, tz)}
            {post.edited ? " · edited" : ""}
            {post.pinned ? " · pinned by Leah" : ""}
            {post.hidden ? " · hidden" : ""}
          </div>
        </div>
      </div>
      <div className="post-body">{full || post.body.length < 600 ? post.body : `${post.body.slice(0, 560)}…`}</div>
      {post.photoUrl && <img className="post-photo" src={post.photoUrl} alt="A photo shared with the post" loading="lazy" />}
      <div className="row-between">
        <ReactionButton type="post" id={post.id} label={post.reaction.label} names={post.reaction.names} mine={post.reaction.mine} readOnly={readOnly} />
        {!full && (
          <Link href={`/table/post/${post.id}`} className="btn btn--small">
            {post.replyCount === 0 ? "Reply" : post.replyCount === 1 ? "1 reply" : `${post.replyCount} replies`}
          </Link>
        )}
      </div>
      {(post.canEdit || post.canModerate) && !readOnly && (
        <div className="row" style={{ justifyContent: "flex-end", gap: 0 }}>
          {post.canEdit && <OwnerActions kind="post" id={post.id} body={post.body} goBackOnDelete={full} />}
          {post.canModerate && <ModActions kind="post" id={post.id} pinned={post.pinned} hidden={post.hidden} />}
        </div>
      )}
    </article>
  );
}
