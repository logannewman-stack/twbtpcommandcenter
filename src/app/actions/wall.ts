"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireWriter } from "@/lib/auth";
import { sql } from "@/lib/db";
import { savePhoto } from "@/lib/images";
import { CAPACITY_KEYS } from "@/lib/program";
import { deleteFile } from "@/lib/storage";

export type WallState = { ok?: boolean; error?: string; kind?: string };

export async function addWallItem(_prev: WallState, form: FormData): Promise<WallState> {
  const me = await requireWriter();
  const kind = String(form.get("kind") ?? "");
  if (kind === "vision") {
    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo of your board first." };
    const word = z.string().trim().max(40).parse(form.get("word") ?? "");
    try {
      const key = await savePhoto(file, `wall/${me.id}`);
      await sql`insert into wall_items (member_id, kind, photo_path, word) values (${me.id}, 'vision', ${key}, ${word || null})`;
    } catch (e) {
      return { error: e instanceof Error ? e.message : "We couldn't add that photo." };
    }
  } else if (kind === "gratitude") {
    const body = z.string().trim().min(1).max(280).safeParse(form.get("body"));
    if (!body.success) return { error: "One line is all it takes." };
    await sql`insert into wall_items (member_id, kind, body) values (${me.id}, 'gratitude', ${body.data})`;
  } else if (kind === "progress") {
    const body = z.string().trim().min(1).max(500).safeParse(form.get("body"));
    const capacity = String(form.get("capacity") ?? "");
    if (!body.success) return { error: "Tell us your win in a few words." };
    if (!CAPACITY_KEYS.includes(capacity as never)) return { error: "Choose the capacity it grew." };
    await sql`insert into wall_items (member_id, kind, body, capacity) values (${me.id}, 'progress', ${body.data}, ${capacity})`;
  } else {
    return { error: "Choose what you'd like to add." };
  }
  revalidatePath("/wall");
  revalidatePath("/");
  return { ok: true, kind };
}

export async function deleteWallItem(id: string) {
  const me = await requireWriter();
  const [w] = await sql<{ photo_path: string | null }[]>`
    delete from wall_items where id = ${z.string().uuid().parse(id)} and (member_id = ${me.id} or ${me.role === "admin"}) returning photo_path`;
  if (w) {
    await deleteFile(w.photo_path);
    await sql`delete from reactions where target_type = 'wall' and target_id = ${id}`;
  }
  revalidatePath("/wall");
}

export async function hideWallItem(id: string, hidden: boolean) {
  await requireAdmin();
  await sql`update wall_items set hidden = ${hidden} where id = ${z.string().uuid().parse(id)}`;
  revalidatePath("/wall");
}
