import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canWrite, requireMember } from "@/lib/auth";
import { groupPeople, groupPosts, markGroupSeen, openGroup } from "@/lib/data/groups";
import { signedUrl } from "@/lib/storage";
import { now, timeAgo } from "@/lib/time";
import { curly } from "@/lib/typeset";
import { fullName, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icons";
import { GroupComposer, GroupReplyForm, TakeDown } from "../GroupForms";

export const metadata: Metadata = { title: "Your group" };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember({ clients: true });
  const { id } = await params;
  const group = await openGroup(id, me);
  if (!group) notFound();
  const isAdmin = me.role === "admin";
  const [people, posts] = await Promise.all([groupPeople(group.id), groupPosts(group.id)]);
  await markGroupSeen(group.id, me.id);
  const photoIds = new Set<string>();
  const paths = new Map<string, string>();
  for (const p of [...people, ...posts, ...posts.flatMap((p) => p.replies)]) {
    if (p.photo_path && !photoIds.has(p.photo_path)) {
      photoIds.add(p.photo_path);
      const url = await signedUrl(p.photo_path);
      if (url) paths.set(p.photo_path, url);
    }
  }
  const photo = (p: { photo_path: string | null }) => (p.photo_path ? (paths.get(p.photo_path) ?? null) : null);
  const today = now();
  const tz = me.time_zone;
  const writable = canWrite(me) && !group.archived;

  return (
    <div className="stack">
      <header className="page-head">
        {isAdmin && (
          <Link href="/desk/people#groups" className="back-link">
            <Icon name="arrow" className="flip" /> People and invitations
          </Link>
        )}
        <p className="label" style={isAdmin ? { marginTop: 6 } : undefined}>
          {isAdmin ? "A group" : "Your group"}
        </p>
        <h1 className="page-title">{group.name}</h1>
        <p className="page-lede">{group.about || "A small circle with Leah. Only the people in this group can read what's shared here."}</p>
        {people.length > 0 && (
          <ul className="group-people" aria-label="In this group">
            {people.map((p) => (
              <li key={p.id}>
                <Avatar initials={initials(p)} photoUrl={photo(p)} size="sm" tint={fullName(p)} />
                <span className="small">{p.id === me.id ? "You" : p.first_name}</span>
              </li>
            ))}
          </ul>
        )}
      </header>

      {group.archived && (
        <p className="notice" role="status">
          This group is closed. Its people no longer see it; you and your team still can.
        </p>
      )}

      {writable && <GroupComposer groupId={group.id} groupName={group.name} />}

      <section className="stack-sm" aria-label={`${group.name} posts`}>
        {posts.length === 0 ? (
          <p className="card card--plain empty" style={{ margin: 0 }}>
            Nothing shared yet. The first post sets the tone: a question, a win, or what you&apos;re working through this week.
          </p>
        ) : (
          posts.map((p) => {
            const name = fullName(p);
            return (
              <article key={p.id} className="card post" aria-label={`${name} in ${group.name}`}>
                <div className="post-head">
                  <Avatar initials={initials(p)} photoUrl={photo(p)} tint={name} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="post-author">{p.member_id === me.id ? "You" : name}</div>
                    <div className="meta small">{timeAgo(p.created_at, today, tz)}</div>
                  </div>
                </div>
                <div className="post-body">{curly(p.body)}</div>
                {p.replies.length > 0 && (
                  <ul className="replies group-replies" aria-label={`Replies to ${p.first_name}`}>
                    {p.replies.map((r) => (
                      <li key={r.id} className="reply">
                        <div className="post-head">
                          <Avatar initials={initials(r)} photoUrl={photo(r)} size="sm" tint={fullName(r)} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="post-author">{r.member_id === me.id ? "You" : fullName(r)}</div>
                            <div className="meta small">{timeAgo(r.created_at, today, tz)}</div>
                          </div>
                          {(r.member_id === me.id || isAdmin) && <TakeDown kind="reply" id={r.id} label="Take down" />}
                        </div>
                        <div className="post-body">{curly(r.body)}</div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="row group-post-foot">
                  {writable && (
                    <details className="group-reply">
                      <summary className="reply-link">
                        <Icon name="letter" />
                        Reply
                      </summary>
                      <GroupReplyForm postId={p.id} to={p.member_id === me.id ? "your post" : p.first_name} />
                    </details>
                  )}
                  {(p.member_id === me.id || isAdmin) && <TakeDown kind="post" id={p.id} label="Take down" />}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
