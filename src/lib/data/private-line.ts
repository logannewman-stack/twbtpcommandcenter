import "server-only";
import { sql } from "../db";
import type { Member } from "../types";

// The Concierge Year's private line: one thread per Concierge woman, read only by her and Leah.

export type PrivateMessage = { id: string; member_id: string; from_leah: boolean; body: string; created_at: Date; read_at: Date | null };

/** Unread messages for the menu badge: Leah's replies for her, or new notes from every line for Leah. */
export async function privateLineUnread(viewer: Pick<Member, "id" | "role" | "team">): Promise<number> {
  if (viewer.role === "admin" && viewer.team) return 0; // the team never reads the private lines
  const [{ n }] =
    viewer.role === "admin"
      ? await sql<{ n: number }[]>`select count(*)::int as n from private_messages where not from_leah and read_at is null`
      : await sql<{ n: number }[]>`select count(*)::int as n from private_messages where member_id = ${viewer.id} and from_leah and read_at is null`;
  return n;
}

export async function thread(memberId: string): Promise<PrivateMessage[]> {
  return sql<PrivateMessage[]>`select * from private_messages where member_id = ${memberId} order by created_at`;
}

/** Mark the other side's messages read when this side opens the thread. */
export async function markRead(memberId: string, readerIsLeah: boolean): Promise<void> {
  await sql`update private_messages set read_at = now()
            where member_id = ${memberId} and read_at is null and from_leah = ${!readerIsLeah}`;
}

export type LineSummary = { id: string; first_name: string; last_name: string; photo_path: string | null; last_body: string | null; last_at: Date | null; last_from_leah: boolean | null; unread: number };

export async function allLines(): Promise<LineSummary[]> {
  return sql<LineSummary[]>`
    select m.id, m.first_name, m.last_name, m.photo_path,
           l.body as last_body, l.created_at as last_at, l.from_leah as last_from_leah,
           (select count(*)::int from private_messages u where u.member_id = m.id and not u.from_leah and u.read_at is null) as unread
    from members m
    left join lateral (select body, created_at, from_leah from private_messages p where p.member_id = m.id order by created_at desc limit 1) l on true
    where m.level = 'concierge' and m.role = 'member' and m.status <> 'paused'
    order by l.created_at desc nulls last, m.first_name`;
}
