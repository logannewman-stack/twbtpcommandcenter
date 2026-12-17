"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember, requireWriter } from "@/lib/auth";
import { sql } from "@/lib/db";
import { now, programMonth } from "@/lib/time";

export async function markLibrarySeen() {
  const me = await requireMember();
  await sql`update members set library_seen_at = now() where id = ${me.id}`;
}

export async function saveStatement(statement: string) {
  const me = await requireWriter();
  const s = z.string().trim().max(600).parse(statement);
  await sql`
    insert into blueprints (member_id, statement) values (${me.id}, ${s})
    on conflict (member_id) do update set statement = excluded.statement, updated_at = now()`;
  revalidatePath("/blueprint");
}

export type NoteState = { saved?: boolean; error?: string };

export async function saveNote(_prev: NoteState, form: FormData): Promise<NoteState> {
  const me = await requireWriter();
  const body = z.string().trim().max(8000).safeParse(form.get("body"));
  if (!body.success) return { error: "That note is a little long. Could you trim it?" };
  const shared = form.get("shared") === "on";
  const id = form.get("id");
  const month = programMonth(now(), me.time_zone);
  if (typeof id === "string" && id) {
    await sql`update notes set body = ${body.data}, shared_with_leah = ${shared}, updated_at = now() where id = ${id} and member_id = ${me.id}`;
  } else if (body.data) {
    await sql`insert into notes (member_id, month, body, shared_with_leah) values (${me.id}, ${month}, ${body.data}, ${shared})`;
  }
  revalidatePath("/blueprint");
  return { saved: true };
}

export async function deleteNote(id: string) {
  const me = await requireWriter();
  await sql`delete from notes where id = ${id} and member_id = ${me.id}`;
  revalidatePath("/blueprint");
}
