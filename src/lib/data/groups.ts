import "server-only";
import { sql } from "../db";
import type { Member } from "../types";

// Groups: small circles Leah runs (a mastermind, a cohort), each with its own Table. Only the
// group's own people, Leah and her team see a group. Posts carry names; there is no anonymous
// posting in a group, because everyone in it knows everyone.

export type Group = { id: string; name: string; about: string; archived: boolean; created_at: Date; people: number };

export type GroupPerson = { id: string; first_name: string; last_name: string; photo_path: string | null; role: string; level: string };

export type GroupReply = { id: string; member_id: string; first_name: string; last_name: string; photo_path: string | null; body: string; created_at: Date };

export type GroupPost = GroupReply & { replies: GroupReply[] };

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Every group, for Leah and her team. */
export async function allGroups(opts: { archived?: boolean } = {}): Promise<Group[]> {
  return sql<Group[]>`
    select g.*, (select count(*)::int from coaching_group_members gm join members m on m.id = gm.member_id
                 where gm.group_id = g.id and m.status <> 'paused') as people
    from coaching_groups g
    where ${opts.archived ? sql`true` : sql`not g.archived`}
    order by g.archived, g.created_at`;
}

/** The groups she's in, with how many posts and replies are new since she last looked. */
export async function groupsFor(viewer: Pick<Member, "id">): Promise<(Group & { unread: number })[]> {
  return sql<(Group & { unread: number })[]>`
    select g.*, 0 as people,
      (select count(*)::int from group_posts p where p.group_id = g.id and p.member_id <> ${viewer.id}
         and p.created_at > coalesce(gm.seen_at, gm.added_at))
      + (select count(*)::int from group_replies r join group_posts p on p.id = r.post_id
         where p.group_id = g.id and r.member_id <> ${viewer.id} and r.created_at > coalesce(gm.seen_at, gm.added_at)) as unread
    from coaching_groups g join coaching_group_members gm on gm.group_id = g.id and gm.member_id = ${viewer.id}
    where not g.archived
    order by g.created_at`;
}

/** A group she may open: one she's in, or any group for Leah and her team. */
export async function openGroup(id: string, viewer: Pick<Member, "id" | "role">): Promise<Group | null> {
  if (!isId(id)) return null;
  const [g] = await sql<Group[]>`
    select g.*, 0 as people from coaching_groups g
    where g.id = ${id}
      and (${viewer.role === "admin"} or (not g.archived and exists (
        select 1 from coaching_group_members gm where gm.group_id = g.id and gm.member_id = ${viewer.id})))`;
  return g ?? null;
}

export async function groupPeople(groupId: string): Promise<GroupPerson[]> {
  return sql<GroupPerson[]>`
    select m.id, m.first_name, m.last_name, m.photo_path, m.role, m.level
    from coaching_group_members gm join members m on m.id = gm.member_id
    where gm.group_id = ${groupId} and m.status <> 'paused'
    order by m.first_name, m.last_name`;
}

export async function groupPosts(groupId: string, limit = 60): Promise<GroupPost[]> {
  const posts = await sql<GroupReply[]>`
    select p.id, p.member_id, m.first_name, m.last_name, m.photo_path, p.body, p.created_at
    from group_posts p join members m on m.id = p.member_id
    where p.group_id = ${groupId}
    order by p.created_at desc limit ${limit}`;
  if (!posts.length) return [];
  const replies = await sql<(GroupReply & { post_id: string })[]>`
    select r.id, r.post_id, r.member_id, m.first_name, m.last_name, m.photo_path, r.body, r.created_at
    from group_replies r join members m on m.id = r.member_id
    where r.post_id = any(${posts.map((p) => p.id)}::uuid[])
    order by r.created_at`;
  return posts.map((p) => ({ ...p, replies: replies.filter((r) => r.post_id === p.id) }));
}

export async function markGroupSeen(groupId: string, memberId: string): Promise<void> {
  await sql`update coaching_group_members set seen_at = now() where group_id = ${groupId} and member_id = ${memberId}`;
}

/** Each person's groups, for People and invitations: member id to group ids. */
export async function groupIdsByPerson(): Promise<Map<string, string[]>> {
  const rows = await sql<{ member_id: string; group_id: string }[]>`select member_id, group_id from coaching_group_members`;
  const map = new Map<string, string[]>();
  for (const r of rows) map.set(r.member_id, [...(map.get(r.member_id) ?? []), r.group_id]);
  return map;
}
