import { getCurrentMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { MONTH_NAMES, room } from "@/lib/program";
import { fullName } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Her private notes and her own posts and replies, as a plain text file. */
export async function GET() {
  const me = await getCurrentMember();
  if (!me) return new Response("Please sign in first.", { status: 401 });
  const notes = await sql<{ month: number; body: string; shared_with_leah: boolean; updated_at: Date }[]>`
    select month, body, shared_with_leah, updated_at from notes where member_id = ${me.id} order by month, updated_at`;
  const posts = await sql<{ room: string; body: string; anonymous: boolean; created_at: Date }[]>`
    select room, body, anonymous, created_at from posts where member_id = ${me.id} order by created_at`;
  const replies = await sql<{ body: string; created_at: Date }[]>`
    select body, created_at from replies where member_id = ${me.id} order by created_at`;
  const wall = await sql<{ kind: string; body: string | null; word: string | null; created_at: Date }[]>`
    select kind, body, word, created_at from wall_items where member_id = ${me.id} order by created_at`;

  const d = (x: Date) => x.toISOString().slice(0, 10);
  const lines = [
    `The Owners' Lounge · ${fullName(me)}`,
    `Downloaded ${d(new Date())}`,
    "",
    "MY PRIVATE NOTES",
    ...(notes.length ? notes.flatMap((n) => [`${MONTH_NAMES[n.month - 1]}${n.shared_with_leah ? " (shared with Leah)" : ""}`, n.body, ""]) : ["None yet.", ""]),
    "MY POSTS AT THE TABLE",
    ...(posts.length ? posts.flatMap((p) => [`${d(p.created_at)} · ${room(p.room)?.name ?? p.room}${p.anonymous ? " · without my name" : ""}`, p.body, ""]) : ["None yet.", ""]),
    "MY REPLIES",
    ...(replies.length ? replies.flatMap((r) => [d(r.created_at), r.body, ""]) : ["None yet.", ""]),
    "MY CELEBRATION WALL",
    ...(wall.length ? wall.flatMap((w) => [`${d(w.created_at)} · ${w.kind}`, w.body ?? (w.word ? `Word for the year: ${w.word}` : "A vision board photo"), ""]) : ["None yet.", ""]),
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="my-owners-lounge.txt"',
      "Cache-Control": "no-store",
    },
  });
}
