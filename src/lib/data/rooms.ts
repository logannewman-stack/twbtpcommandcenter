import "server-only";
import { sql } from "../db";
import type { Member } from "../types";

// My Room: one room per woman, filled by Leah and worked in by her. Only the two of them read it:
// not Leah's team, not the other women.

export type RoomReply = {
  id: string;
  item_id: string;
  from_leah: boolean;
  body: string;
  file_path: string | null;
  file_name: string | null;
  read_at: Date | null;
  created_at: Date;
};

export type RoomFile = { id: string; item_id: string; file_path: string; file_name: string; size_bytes: number | null };

export type RoomItem = {
  id: string;
  member_id: string;
  from_leah: boolean;
  is_task: boolean;
  title: string;
  body: string;
  link: string | null;
  done_at: Date | null;
  read_at: Date | null;
  created_at: Date;
  updated_at: Date;
  files: RoomFile[];
  replies: RoomReply[];
};

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Everyone in the Lounge or coached by Leah has a room; Leah and her team don't. */
export const roomHolders = () => sql`m.role <> 'admin' and m.status <> 'paused'`;

/** The woman whose room this is, if she has one. */
export async function roomHolder(memberId: string): Promise<Member | undefined> {
  if (!isId(memberId)) return undefined;
  const [m] = await sql<Member[]>`select * from members m where m.id = ${memberId} and ${roomHolders()}`;
  return m;
}

/** Her room: what's still to do first, in the order Leah gave it, then everything else, newest first. */
export async function roomItems(memberId: string): Promise<RoomItem[]> {
  const items = await sql<Omit<RoomItem, "replies" | "files">[]>`
    select * from room_items where member_id = ${memberId}
    order by (is_task and done_at is null) desc,
             case when is_task and done_at is null then created_at end asc,
             created_at desc`;
  if (!items.length) return [];
  const ids = items.map((i) => i.id);
  const [replies, files] = await Promise.all([
    sql<RoomReply[]>`select * from room_replies where item_id = any(${ids}::uuid[]) order by created_at`,
    sql<RoomFile[]>`select id, item_id, file_path, file_name, size_bytes from room_files where item_id = any(${ids}::uuid[]) order by sort, created_at`,
  ]);
  return items.map((i) => ({ ...i, files: files.filter((f) => f.item_id === i.id), replies: replies.filter((r) => r.item_id === i.id) }));
}

/** One item with the room it sits in. */
export async function roomItem(itemId: string): Promise<{ id: string; member_id: string; from_leah: boolean; is_task: boolean; title: string } | undefined> {
  if (!isId(itemId)) return undefined;
  const [i] = await sql<{ id: string; member_id: string; from_leah: boolean; is_task: boolean; title: string }[]>`
    select i.id, i.member_id, i.from_leah, i.is_task, i.title
    from room_items i join members m on m.id = i.member_id
    where i.id = ${itemId} and ${roomHolders()}`;
  return i;
}

/** Of these stored files, the ones nothing in any room points at anymore (safe to delete). */
export async function unusedRoomFiles(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const used = await sql<{ p: string }[]>`
    select file_path as p from room_files where file_path = any(${paths})
    union select file_path from room_replies where file_path = any(${paths})`;
  const keep = new Set(used.map((u) => u.p));
  return [...new Set(paths)].filter((p) => !keep.has(p));
}

/** Everyone with a room, for Leah's "share with several women" list. */
export async function roomHolderList(): Promise<{ id: string; first_name: string; last_name: string; role: "member" | "client"; status: string }[]> {
  return sql<{ id: string; first_name: string; last_name: string; role: "member" | "client"; status: string }[]>`
    select m.id, m.first_name, m.last_name, m.role, m.status from members m where ${roomHolders()}
    order by (m.role = 'member') desc, m.first_name, m.last_name`;
}

/** New in the room for the menu badge: Leah's additions for her, or the women's for Leah. */
export async function roomUnread(viewer: Pick<Member, "id" | "role" | "team">): Promise<number> {
  if (viewer.role === "admin" && viewer.team) return 0; // the team never reads the rooms
  if (viewer.role === "admin") {
    const [{ n }] = await sql<{ n: number }[]>`
      select ((select count(*) from room_items i join members m on m.id = i.member_id
                where not i.from_leah and i.read_at is null and ${roomHolders()})
            + (select count(*) from room_replies r join room_items i on i.id = r.item_id join members m on m.id = i.member_id
                where not r.from_leah and r.read_at is null and ${roomHolders()}))::int as n`;
    return n;
  }
  const [{ n }] = await sql<{ n: number }[]>`
    select ((select count(*) from room_items where member_id = ${viewer.id} and from_leah and read_at is null)
          + (select count(*) from room_replies r join room_items i on i.id = r.item_id
              where i.member_id = ${viewer.id} and r.from_leah and r.read_at is null))::int as n`;
  return n;
}

/** Mark the other side's additions read when this side opens the room. */
export async function markRoomRead(memberId: string, readerIsLeah: boolean): Promise<void> {
  await sql`update room_items set read_at = now() where member_id = ${memberId} and read_at is null and from_leah = ${!readerIsLeah}`;
  await sql`update room_replies r set read_at = now() from room_items i
            where i.id = r.item_id and i.member_id = ${memberId} and r.read_at is null and r.from_leah = ${!readerIsLeah}`;
}

/** How many unread things one side has added to one room within the last hour (for one email per burst). */
export async function recentFromSide(memberId: string, fromLeah: boolean): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`
    select ((select count(*) from room_items where member_id = ${memberId} and from_leah = ${fromLeah}
              and read_at is null and created_at > now() - interval '1 hour')
          + (select count(*) from room_replies r join room_items i on i.id = r.item_id
              where i.member_id = ${memberId} and r.from_leah = ${fromLeah} and r.read_at is null
              and r.created_at > now() - interval '1 hour'))::int as n`;
  return n;
}

export type RoomSummary = {
  id: string;
  first_name: string;
  last_name: string;
  photo_path: string | null;
  role: "member" | "client";
  level: string;
  status: string;
  coaching: boolean;
  practice: string | null;
  items: number;
  open_tasks: number;
  done_tasks: number;
  unread: number;
  last_at: Date | null;
};

/** Every room, for Leah: the busiest and newest first. */
export async function allRooms(): Promise<RoomSummary[]> {
  return sql<RoomSummary[]>`
    select m.id, m.first_name, m.last_name, m.photo_path, m.role, m.level, m.status, m.coaching, p.practice,
           (select count(*)::int from room_items i where i.member_id = m.id) as items,
           (select count(*)::int from room_items i where i.member_id = m.id and i.is_task and i.done_at is null) as open_tasks,
           (select count(*)::int from room_items i where i.member_id = m.id and i.is_task and i.done_at is not null) as done_tasks,
           ((select count(*) from room_items i where i.member_id = m.id and not i.from_leah and i.read_at is null)
             + (select count(*) from room_replies r join room_items i on i.id = r.item_id
                 where i.member_id = m.id and not r.from_leah and r.read_at is null))::int as unread,
           greatest((select max(greatest(i.created_at, coalesce(i.done_at, i.created_at))) from room_items i where i.member_id = m.id),
                    (select max(r.created_at) from room_replies r join room_items i on i.id = r.item_id where i.member_id = m.id)) as last_at
    from members m
    left join profiles p on p.member_id = m.id
    where ${roomHolders()}
    order by (m.role = 'member') desc, last_at desc nulls last, m.first_name, m.last_name`;
}

/** Her open things to do, for the Welcome page. */
export async function openTasks(memberId: string): Promise<{ id: string; title: string }[]> {
  return sql<{ id: string; title: string }[]>`
    select id, title from room_items where member_id = ${memberId} and is_task and done_at is null order by created_at limit 50`;
}
