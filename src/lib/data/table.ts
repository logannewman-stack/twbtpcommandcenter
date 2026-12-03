import "server-only";
import { sql } from "../db";
import { toViewPost, toViewReply, type PostRow, type ReactionRow, type ReplyRow, type ViewPost, type ViewReply, type Viewer } from "../community";
import { signedUrls } from "../storage";

export type PostWithUrls = ViewPost & { photoUrl: string | null; authorPhotoUrl: string | null };
export type ReplyWithUrls = ViewReply & { authorPhotoUrl: string | null };

async function reactionsFor(type: "post" | "reply" | "wall", ids: string[]): Promise<Map<string, ReactionRow[]>> {
  const map = new Map<string, ReactionRow[]>();
  if (!ids.length) return map;
  const rows = await sql<ReactionRow[]>`
    select r.target_id, r.member_id, m.first_name, m.last_name
    from reactions r join members m on m.id = r.member_id
    where r.target_type = ${type} and r.target_id in ${sql(ids)}
    order by r.created_at`;
  for (const r of rows) map.set(r.target_id, [...(map.get(r.target_id) ?? []), r]);
  return map;
}

/** Sign photo links. Author photos are only signed when the viewer may see who wrote it. */
async function withUrls<T extends { photoKey?: string | null; author: { photoKey: string | null } | null }>(items: T[]) {
  const keys = new Set<string>();
  for (const i of items) {
    if (i.photoKey) keys.add(i.photoKey);
    if (i.author?.photoKey) keys.add(i.author.photoKey);
  }
  const list = [...keys];
  const urls = await signedUrls(list);
  const url = new Map(list.map((k, i) => [k, urls[i]]));
  return items.map((i) => ({
    ...i,
    photoUrl: i.photoKey ? url.get(i.photoKey) ?? null : null,
    authorPhotoUrl: i.author?.photoKey ? url.get(i.author.photoKey) ?? null : null,
  }));
}

const postSelect = () => sql`
  select p.id, p.room, p.body, p.photo_path as photo_path_post, p.anonymous, p.pinned, p.hidden, p.created_at, p.updated_at,
         m.id as member_id, m.first_name, m.last_name, m.photo_path,
         (select count(*)::int from replies r where r.post_id = p.id and not r.hidden) as reply_count
  from posts p join members m on m.id = p.member_id`;

export async function listPosts(viewer: Viewer, room: string | null, limit = 40): Promise<PostWithUrls[]> {
  const admin = viewer.role === "admin";
  const rows = await sql<PostRow[]>`
    ${postSelect()}
    where (${room}::text is null or p.room = ${room}) and (${admin} or not p.hidden)
    order by p.pinned desc, p.created_at desc
    limit ${limit}`;
  const reactions = await reactionsFor("post", rows.map((r) => r.id));
  const views = rows.map((r) => toViewPost(r, viewer, reactions.get(r.id) ?? []));
  return withUrls(views) as Promise<PostWithUrls[]>;
}

export async function getPost(viewer: Viewer, id: string): Promise<{ post: PostWithUrls; replies: ReplyWithUrls[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const admin = viewer.role === "admin";
  const [row] = await sql<PostRow[]>`${postSelect()} where p.id = ${id} and (${admin} or not p.hidden)`;
  if (!row) return null;
  const replyRows = await sql<ReplyRow[]>`
    select r.id, r.post_id, r.body, r.hidden, r.created_at, r.updated_at, m.id as member_id, m.first_name, m.last_name, m.photo_path
    from replies r join members m on m.id = r.member_id
    where r.post_id = ${id} and (${admin} or not r.hidden)
    order by r.created_at`;
  const postReactions = await reactionsFor("post", [row.id]);
  const replyReactions = await reactionsFor("reply", replyRows.map((r) => r.id));
  const [post] = (await withUrls([toViewPost(row, viewer, postReactions.get(row.id) ?? [])])) as PostWithUrls[];
  const replies = (await withUrls(replyRows.map((r) => ({ ...toViewReply(r, row, viewer, replyReactions.get(r.id) ?? []), photoKey: null })))) as ReplyWithUrls[];
  return { post, replies };
}

/** Her Becoming Buddy (or buddies, in a trio) for a season. */
export async function buddiesOf(memberId: string, season: number) {
  return sql<{ id: string; first_name: string; last_name: string; city: string | null; state: string | null }[]>`
    select m.id, m.first_name, m.last_name, p.city, p.state
    from buddies b join members m on m.id = b.member_id left join profiles p on p.member_id = m.id
    where b.season = ${season} and b.member_id <> ${memberId}
      and b.group_no = (select group_no from buddies where season = ${season} and member_id = ${memberId})`;
}

export async function notesBetween(a: string, b: string[], limit = 4) {
  if (!b.length) return [];
  return sql<{ id: string; from_member: string; body: string; created_at: Date; first_name: string }[]>`
    select n.id, n.from_member, n.body, n.created_at, m.first_name
    from buddy_messages n join members m on m.id = n.from_member
    where (n.from_member = ${a} and n.to_member in ${sql(b)}) or (n.to_member = ${a} and n.from_member in ${sql(b)})
    order by n.created_at desc limit ${limit}`;
}
