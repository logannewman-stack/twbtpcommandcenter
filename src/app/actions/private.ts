"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canWrite, isLeah as isLeahAccount, requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loungeUrl } from "@/lib/env";
import { sendEmail } from "@/lib/email/send";
import { privateLineEmail } from "@/lib/email/templates";
import { setSetting } from "@/lib/data/program-data";
import { lineHolder } from "@/lib/data/private-line";
import { hasPrivateLine, type Member } from "@/lib/types";

export type LineState = { ok?: boolean; error?: string };

/**
 * Send a note on a private line. A Concierge woman or a coaching client writes on her own line;
 * Leah writes on any.
 */
export async function sendPrivateMessage(_prev: LineState, form: FormData): Promise<LineState> {
  const me = await requireMember({ clients: true });
  const body = z.string().trim().min(1).max(4000).safeParse(form.get("body"));
  if (!body.success) return { error: "Write a few words first." };
  if (me.role === "admin" && me.team) return { error: "The private lines are for Leah alone." };
  const isLeah = isLeahAccount(me);

  let lineOwner: Member | undefined;
  if (isLeah) {
    lineOwner = await lineHolder(String(form.get("member_id") ?? ""));
    if (!lineOwner) return { error: "We couldn't find her line." };
  } else {
    if (!hasPrivateLine(me)) return { error: "The private line is part of The Concierge Year and coaching with Leah." };
    if (!canWrite(me)) return { error: "Your year has wrapped, so the line is read only now." };
    lineOwner = me;
  }

  await sql`insert into private_messages (member_id, from_leah, body) values (${lineOwner.id}, ${isLeah}, ${body.data})`;

  // One email per burst: skip it if the other side already has an unread note from this side in the last hour.
  const [recent] = await sql<{ n: number }[]>`
    select count(*)::int as n from private_messages
    where member_id = ${lineOwner.id} and from_leah = ${isLeah} and read_at is null and created_at > now() - interval '1 hour'`;
  if (recent.n <= 1) {
    if (isLeah) {
      await sendEmail({
        to: lineOwner.email,
        memberId: lineOwner.id,
        kind: "private_message",
        ...privateLineEmail({ toFirstName: lineOwner.first_name, fromName: "Leah", toLeah: false, href: loungeUrl("/private") }),
      });
    } else {
      const [leah] = await sql<{ id: string; email: string; first_name: string }[]>`select id, email, first_name from members where role = 'admin' and not team order by created_at limit 1`;
      if (leah) {
        await sendEmail({
          to: leah.email,
          memberId: leah.id,
          kind: "private_message",
          ...privateLineEmail({ toFirstName: leah.first_name, fromName: me.first_name, toLeah: true, href: loungeUrl(`/private/${me.id}`) }),
        });
      }
    }
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveLineNote(_prev: LineState, form: FormData): Promise<LineState> {
  const me = await requireMember();
  if (!isLeahAccount(me)) return { error: "Only Leah can change this." };
  const note = z.string().trim().max(300).parse(form.get("note") ?? "");
  await setSetting("private_line_note", note);
  revalidatePath("/private");
  return { ok: true };
}
