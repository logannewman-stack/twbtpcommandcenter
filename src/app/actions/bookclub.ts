"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWriter } from "@/lib/auth";
import { sql } from "@/lib/db";
import { now, programMonth } from "@/lib/time";

export type ActionState = { ok?: boolean; error?: string };

/** "Count me in this month". This also turns her Book Club calendar feed on or off. */
export async function setCountMeIn(on: boolean) {
  const me = await requireWriter();
  const month = programMonth(now(), me.time_zone);
  await sql`
    insert into book_club (member_id, month, opted_in) values (${me.id}, ${month}, ${on})
    on conflict (member_id, month) do update set opted_in = excluded.opted_in, updated_at = now()`;
  // Later months she already said yes to follow the same choice, so the feed reads her latest answer.
  await sql`update book_club set opted_in = ${on} where member_id = ${me.id} and month > ${month}`;
  revalidatePath("/book-club");
  revalidatePath("/me");
}

export async function saveOneAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireWriter();
  const month = programMonth(now(), me.time_zone);
  const action = z.string().trim().max(400).safeParse(form.get("one_action") ?? "");
  if (!action.success) return { error: "Keep it to a sentence or two." };
  const told = form.get("told_someone") === "on";
  const share = form.get("share_action") === "on";
  await sql`
    insert into book_club (member_id, month, opted_in, one_action, told_someone, share_action)
    values (${me.id}, ${month}, true, ${action.data || null}, ${told}, ${share})
    on conflict (member_id, month) do update set one_action = excluded.one_action, told_someone = excluded.told_someone,
      share_action = excluded.share_action, updated_at = now()`;
  revalidatePath("/book-club");
  return { ok: true };
}
