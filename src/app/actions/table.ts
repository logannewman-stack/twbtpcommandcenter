"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireWriter } from "@/lib/auth";
import { sql } from "@/lib/db";
import { savePhoto } from "@/lib/images";
import { deliverNote, notifyReplies } from "@/lib/notify";
import { ROOMS, WALL_REACTION, room as roomInfo } from "@/lib/program";
import { deleteFile } from "@/lib/storage";

export type PostState = { ok?: boolean; error?: string };
export type NoteResult = { sent?: boolean; error?: string };

const Body = z.string().trim().min(1, "Write a few words first.").max(5000, "That's a lot to hold. Could you trim it a little?");
const Id = z.string().uuid();

function revalidateTable() {
  revalidatePath("/table", "layout");
  revalidatePath("/");
}

export async function createPost(_prev: PostState, form: FormData): Promise<PostState> {
  const me = await requireWriter();
  const room = String(form.get("room") ?? "");
  if (!ROOMS.some((r) => r.key === room)) return { error: "Choose a room for your post." };
  const body = Body.safeParse(form.get("body"));
  if (!body.success) return { error: body.error.issues[0].message };
  let photo: string | null = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    try {
      photo = await savePhoto(file, `posts/${me.id}`);
    } catch (e) {
      return { error: e instanceof Error ? e.message : "We couldn't add that photo." };
    }
  }
  const anonymous = form.get("anonymous") === "on";
  await sql`insert into posts (member_id, room, body, photo_path, anonymous) values (${me.id}, ${room}, ${body.data}, ${photo}, ${anonymous})`;
  revalidateTable();
  return { ok: true };
}

export async function editPost(id: string, body: string) {
  const me = await requireWriter();
  const b = Body.parse(body);
  await sql`update posts set body = ${b}, updated_at = now() where id = ${Id.parse(id)} and member_id = ${me.id}`;
  revalidateTable();
}

export async function deletePost(id: string, goBack = false) {
  const me = await requireWriter();
  const [p] = await sql<{ photo_path: string | null }[]>`
    delete from posts where id = ${Id.parse(id)} and (member_id = ${me.id} or ${me.role === "admin"}) returning photo_path`;
  if (p) {
    await deleteFile(p.photo_path);
    await sql`delete from reactions where target_type = 'post' and target_id = ${id}`;
  }
  revalidateTable();
  if (goBack) redirect("/table");
}

export async function createReply(_prev: PostState, form: FormData): Promise<PostState> {
  const me = await requireWriter();
  const postId = Id.safeParse(form.get("post_id"));
  const body = Body.safeParse(form.get("body"));
  if (!postId.success) return { error: "That post isn't here anymore." };
  if (!body.success) return { error: body.error.issues[0].message };
  const [post] = await sql<{ member_id: string }[]>`select member_id from posts where id = ${postId.data} and not hidden`;
  if (!post) return { error: "That post isn't here anymore." };
  await sql`insert into replies (post_id, member_id, body) values (${postId.data}, ${me.id}, ${body.data})`;
  if (post.member_id !== me.id) await notifyReplies(post.member_id);
  revalidateTable();
  return { ok: true };
}

export async function editReply(id: string, body: string) {
  const me = await requireWriter();
  await sql`update replies set body = ${Body.parse(body)}, updated_at = now() where id = ${Id.parse(id)} and member_id = ${me.id}`;
  revalidateTable();
}

export async function deleteReply(id: string) {
  const me = await requireWriter();
  await sql`delete from replies where id = ${Id.parse(id)} and (member_id = ${me.id} or ${me.role === "admin"})`;
  await sql`delete from reactions where target_type = 'reply' and target_id = ${id}`;
  revalidateTable();
}

/** One word reaction, on or off. The word depends on the room (or "Love this" on the Wall). */
export async function toggleReaction(targetType: "post" | "reply" | "wall", targetId: string) {
  const me = await requireWriter();
  const id = Id.parse(targetId);
  let kind = WALL_REACTION;
  if (targetType === "post") {
    const [p] = await sql<{ room: string }[]>`select room from posts where id = ${id}`;
    if (!p) return;
    kind = roomInfo(p.room)?.reaction ?? "I've been there";
  } else if (targetType === "reply") {
    const [r] = await sql<{ room: string }[]>`select p.room from replies r join posts p on p.id = r.post_id where r.id = ${id}`;
    if (!r) return;
    kind = roomInfo(r.room)?.reaction ?? "I've been there";
  } else {
    const [w] = await sql`select 1 from wall_items where id = ${id}`;
    if (!w) return;
  }
  const removed = await sql`delete from reactions where target_type = ${targetType} and target_id = ${id} and member_id = ${me.id} returning id`;
  if (!removed.length) {
    await sql`insert into reactions (target_type, target_id, member_id, kind) values (${targetType}, ${id}, ${me.id}, ${kind}) on conflict do nothing`;
  }
  if (targetType === "wall") revalidatePath("/wall");
  else revalidateTable();
}

export async function sendMemberNote(_prev: NoteResult, form: FormData): Promise<NoteResult> {
  const me = await requireWriter();
  const to = Id.safeParse(form.get("to"));
  const body = z.string().trim().min(1).max(2000).safeParse(form.get("body"));
  if (!to.success || !body.success) return { error: "Write a few words first." };
  if (to.data === me.id) return { error: "That's you!" };
  const [target] = await sql`select 1 from members where id = ${to.data} and status in ('invited', 'active')`;
  if (!target) return { error: "We couldn't find her." };
  await deliverNote(me.id, to.data, body.data);
  revalidatePath("/table");
  return { sent: true };
}

// Leah's moderation ---------------------------------------------------------------------------

export async function moderatePost(id: string, action: "pin" | "unpin" | "hide" | "show") {
  await requireAdmin();
  const pid = Id.parse(id);
  if (action === "pin" || action === "unpin") await sql`update posts set pinned = ${action === "pin"} where id = ${pid}`;
  else await sql`update posts set hidden = ${action === "hide"} where id = ${pid}`;
  revalidateTable();
  revalidatePath("/desk");
}

export async function moderateReply(id: string, action: "hide" | "show") {
  await requireAdmin();
  await sql`update replies set hidden = ${action === "hide"} where id = ${Id.parse(id)}`;
  revalidateTable();
}
