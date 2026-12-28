import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canWrite, requireMember } from "@/lib/auth";
import { getPost } from "@/lib/data/table";
import { now, timeAgo } from "@/lib/time";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icons";
import { PostCard } from "@/components/table/PostCard";
import { ReactionButton } from "@/components/table/ReactionButton";
import { ModActions, OwnerActions } from "@/components/table/ItemActions";
import { ReplyComposer } from "@/components/table/ReplyComposer";
import { curly } from "@/lib/typeset";

export const metadata: Metadata = { title: "The Table" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const { id } = await params;
  const data = await getPost({ id: me.id, role: me.role, team: me.team }, id);
  if (!data) notFound();
  const { post, replies } = data;
  const today = now();
  const writable = canWrite(me);
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <Link href={`/table/${post.room}`} className="back-link">
        <Icon name="arrow" className="flip" />
        Back to {post.roomName}
      </Link>
      <h1 className="sr-only">
        A post from {post.authorLabel} in {post.roomName}
      </h1>
      <PostCard post={post} now={today} tz={me.time_zone} readOnly={!writable} full />
      <section aria-labelledby="replies" className="stack-sm replies">
        <h2 className="section-title" id="replies">
          {replies.length === 0 ? "No replies yet" : replies.length === 1 ? "1 reply" : `${replies.length} replies`}
        </h2>
        {replies.map((r) => (
          <article key={r.id} className="card reply stack-sm" style={r.hidden ? { opacity: 0.6 } : undefined} aria-label={`Reply from ${r.authorLabel}`}>
            <div className="post-head">
              {r.author ? <Avatar initials={r.author.initials} photoUrl={r.authorPhotoUrl} size="sm" tint={r.authorLabel} /> : <span className="avatar avatar--sm avatar--anon" aria-hidden="true" />}
              <div>
                <div style={{ fontWeight: 600, color: "var(--navy)" }}>{r.authorLabel}</div>
                <div className="meta small">
                  {timeAgo(r.createdAt, today, me.time_zone)}
                  {r.edited ? " · edited" : ""}
                  {r.hidden ? " · hidden" : ""}
                </div>
              </div>
            </div>
            <div className="post-body">{curly(r.body)}</div>
            <ReactionButton type="reply" id={r.id} label={r.reaction.label} names={r.reaction.names} mine={r.reaction.mine} readOnly={!writable} />
            {(r.canEdit || r.canModerate) && writable && (
              <div className="row" style={{ justifyContent: "flex-end", gap: 0 }}>
                {r.canEdit && <OwnerActions kind="reply" id={r.id} body={r.body} />}
                {r.canModerate && <ModActions kind="reply" id={r.id} hidden={r.hidden} />}
              </div>
            )}
          </article>
        ))}
        {writable && (
          <div className="card">
            <ReplyComposer postId={post.id} />
          </div>
        )}
      </section>
    </div>
  );
}
