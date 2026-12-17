"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canWrite, isLeah as isLeahAccount, requireMember } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { env, loungeUrl } from "@/lib/env";
import { sendEmail } from "@/lib/email/send";
import { roomEmail } from "@/lib/email/templates";
import { recentFromSide, roomHolder, roomHolders, roomItem, unusedRoomFiles } from "@/lib/data/rooms";
import { contentTypeFor, deleteFile, fileSize, uploadTarget, type UploadTarget } from "@/lib/storage";
import type { Member } from "@/lib/types";

export type RoomState = { ok?: boolean; error?: string; message?: string };
export type RoomUploadStart = { ok: true; target: UploadTarget; path: string } | { ok: false; error: string };

const MAX_UPLOAD_MB = 5000;

type Who = { me: Member; leah: boolean };

/** Who may work in this room: Leah in any, a woman in her own (while her year is open). Never Leah's team. */
async function whoFor(memberId: string | null | undefined): Promise<{ who: Who; her: Member } | { error: string }> {
  const me = await requireMember({ clients: true });
  if (me.role === "admin" && me.team) return { error: "Each room is for Leah and one woman alone." };
  const leah = isLeahAccount(me);
  if (leah) {
    const her = await roomHolder(String(memberId ?? ""));
    if (!her) return { error: "We couldn't find her room." };
    return { who: { me, leah }, her };
  }
  if (memberId && memberId !== me.id) return { error: "That room isn't yours." };
  if (!canWrite(me)) return { error: "Your year has wrapped, so your room is here to read now." };
  return { who: { me, leah }, her: me };
}

function refresh(memberId: string) {
  revalidatePath("/room");
  revalidatePath("/rooms");
  revalidatePath(`/rooms/${memberId}`);
  revalidatePath("/", "layout");
}

/** Files Leah shares into several rooms at once live in one shared folder; each room points at them. */
const SHARED = "rooms/shared/";
const MAX_FILES = 20;

type Upload = { path: string; name: string; size: number };

/**
 * The files sent with a form (file_path and file_name, once per file): each must sit in one of
 * the allowed folders and must really have arrived. Returns them in order, or an error.
 */
async function readFiles(form: FormData, folders: string[], max = MAX_FILES): Promise<Upload[] | { error: string }> {
  const paths = form.getAll("file_path").map((p) => String(p).trim()).filter(Boolean);
  const names = form.getAll("file_name").map((n) => String(n).trim());
  if (paths.length > max) return { error: max === 1 ? "One file at a time here, please." : `Up to ${max} files at a time, please.` };
  const out: Upload[] = [];
  for (const [i, path] of paths.entries()) {
    if (path.includes("..") || path.length > 400 || !folders.some((f) => path.startsWith(f))) return { error: "Something went wrong with that upload. Please try again." };
    // The live preview can run on several servers, each with its own files, so there it takes the browser's word.
    const size = (await fileSize(path)) ?? (env.demo ? 1 : null);
    if (size === null) return { error: "A file didn't arrive. Please try again." };
    const name = (names[i] || path.split("/").pop()!.replace(/^[^-]+-/, "")).slice(0, 200);
    out.push({ path, name, size });
  }
  return out;
}

/** A title from the files when none was given: the file's own name, or the first and how many more. */
function titleFromFiles(files: Upload[]): string {
  if (!files.length) return "";
  const first = files[0].name.replace(/\.[^.]+$/, "").slice(0, 120);
  return files.length === 1 ? first : `${first} and ${files.length - 1} more`;
}

async function saveFiles(itemId: string, files: Upload[]): Promise<void> {
  for (const [i, f] of files.entries()) {
    await sql`insert into room_files (item_id, file_path, file_name, size_bytes, sort) values (${itemId}, ${f.path}, ${f.name}, ${f.size}, ${i})`;
  }
}

async function leahAccount(): Promise<{ id: string; email: string; first_name: string } | undefined> {
  const [leah] = await sql<{ id: string; email: string; first_name: string }[]>`
    select id, email, first_name from members where role = 'admin' and not team order by created_at limit 1`;
  return leah;
}

/** One email per burst: only when this is the first unread thing from this side in the last hour. */
async function tell(who: Who, her: Member, what: "added" | "answered", title: string, isTask: boolean): Promise<boolean> {
  if ((await recentFromSide(her.id, who.leah)) > 1) return false;
  if (who.leah) {
    if (her.status === "invited") return false; // she hasn't come in yet; it's waiting for her when she does
    return sendEmail({
      to: her.email,
      memberId: her.id,
      kind: "room",
      ...roomEmail({ toFirstName: her.first_name, fromName: "Leah", toLeah: false, what, title, isTask, href: loungeUrl("/room") }),
    });
  }
  const leah = await leahAccount();
  if (!leah) return false;
  return sendEmail({
    to: leah.email,
    memberId: leah.id,
    kind: "room",
    ...roomEmail({ toFirstName: leah.first_name, fromName: her.first_name, toLeah: true, what, title, href: loungeUrl(`/rooms/${her.id}`) }),
  });
}

/** Step one of a file: a one time address for the browser to send it to, inside her room's folder. */
export async function startRoomUpload(input: { memberId?: string; shared?: boolean; name: string; size: number }): Promise<RoomUploadStart> {
  let folder: string;
  if (input.shared) {
    // One file for several rooms: Leah only.
    const me = await requireMember({ clients: true });
    if (!isLeahAccount(me)) return { ok: false, error: "Only Leah can share into several rooms." };
    folder = SHARED;
  } else {
    const found = await whoFor(input.memberId);
    if ("error" in found) return { ok: false, error: found.error };
    folder = `rooms/${found.her.id}/`;
  }
  const name = String(input.name ?? "").slice(0, 200);
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const type = contentTypeFor(name);
  if (type === "application/octet-stream")
    return { ok: false, error: `“${name}” can't go in a room. PDFs, Word, Excel, PowerPoint, Keynote, Pages, pictures, audio, video and zip files all can.` };
  if (!(input.size > 0)) return { ok: false, error: "That file is empty." };
  if (input.size > MAX_UPLOAD_MB * 1024 * 1024) return { ok: false, error: "That file is too big to upload here. For a long video, add a YouTube, Vimeo or Loom link." };
  if (env.demo && input.size > 4 * 1024 * 1024) return { ok: false, error: "The preview takes files up to 4 MB." };
  const base =
    name
      .replace(/\.[^.]*$/, "")
      .normalize("NFKD")
      .replace(/[^\w]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "file";
  const path = `${folder}${randomToken(9)}-${base}.${ext}`;
  try {
    return { ok: true, path, target: await uploadTarget(path, type) };
  } catch (e) {
    console.error("startRoomUpload", e);
    return { ok: false, error: "We couldn't get ready for that upload. Please try again in a minute." };
  }
}

const linkSchema = z
  .string()
  .trim()
  .max(1000)
  .refine((s) => !s || /^https?:\/\/\S+$/i.test(s), "That link doesn't look right. It should start with https://");

/** Add something to a room: a note, a file, a link, or (Leah only) something for her to work on. */
export async function addRoomItem(_prev: RoomState, form: FormData): Promise<RoomState> {
  const found = await whoFor(form.get("member_id") as string | null);
  if ("error" in found) return { error: found.error };
  const { who, her } = found;
  const body = z.string().trim().max(8000).parse(form.get("body") ?? "");
  const link = linkSchema.safeParse(form.get("link") ?? "");
  if (!link.success) return { error: link.error.issues[0].message };
  const files = await readFiles(form, [`rooms/${her.id}/`]);
  if ("error" in files) return { error: files.error };
  let title = z.string().trim().max(160).parse(form.get("title") ?? "");
  if (!title) title = titleFromFiles(files) || body.split("\n")[0].slice(0, 120);
  if (!title && link.data) title = link.data.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 80);
  if (!title) return { error: "Give it a title, or add a note, a link or a file." };
  const isTask = who.leah && form.get("is_task") === "on";

  const [item] = await sql<{ id: string }[]>`
    insert into room_items (member_id, from_leah, is_task, title, body, link)
    values (${her.id}, ${who.leah}, ${isTask}, ${title}, ${body}, ${link.data || null})
    returning id`;
  await saveFiles(item.id, files);

  let message = who.leah ? `Added to ${her.first_name}'s room.` : "Added to your room. Leah can see it.";
  if (!who.leah || form.get("notify") === "on") {
    const told = await tell(who, her, "added", title, isTask);
    if (who.leah && told) message = `Added, and ${her.first_name} has an email about it.`;
    if (who.leah && !told && her.status === "invited") message = `Added. ${her.first_name} will find it when she comes in.`;
  }
  refresh(her.id);
  return { ok: true, message };
}

/**
 * Leah puts the same thing in several rooms at once: a PDF for everyone she coaches, a worksheet
 * for a few. Each woman gets her own copy to answer on and tick done; the file is stored once.
 */
export async function addToRooms(_prev: RoomState, form: FormData): Promise<RoomState> {
  const me = await requireMember({ clients: true });
  if (!isLeahAccount(me)) return { error: "Only Leah can share into several rooms." };
  const ids = [...new Set(form.getAll("member_ids").map(String))].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return { error: "Choose at least one woman." };
  const women = await sql<Member[]>`select * from members m where m.id = any(${ids}::uuid[]) and ${roomHolders()} order by m.first_name`;
  if (!women.length) return { error: "We couldn't find those rooms." };
  const body = z.string().trim().max(8000).parse(form.get("body") ?? "");
  const link = linkSchema.safeParse(form.get("link") ?? "");
  if (!link.success) return { error: link.error.issues[0].message };
  const files = await readFiles(form, [SHARED]);
  if ("error" in files) return { error: files.error };
  let title = z.string().trim().max(160).parse(form.get("title") ?? "");
  if (!title) title = titleFromFiles(files) || body.split("\n")[0].slice(0, 120);
  if (!title && link.data) title = link.data.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 80);
  if (!title) return { error: "Give it a title, or add a note, a link or a file." };
  const isTask = form.get("is_task") === "on";
  const notify = form.get("notify") === "on";

  let emailed = 0;
  for (const her of women) {
    const [item] = await sql<{ id: string }[]>`
      insert into room_items (member_id, from_leah, is_task, title, body, link)
      values (${her.id}, true, ${isTask}, ${title}, ${body}, ${link.data || null})
      returning id`;
    await saveFiles(item.id, files);
    if (notify && (await tell({ me, leah: true }, her, "added", title, isTask))) emailed++;
  }
  revalidatePath("/room");
  revalidatePath("/rooms", "layout");
  revalidatePath("/", "layout");
  const n = women.length;
  const where = n === 1 ? `${women[0].first_name}'s room` : `${n} rooms`;
  const told = notify && emailed ? ` ${emailed === n ? (n === 1 ? "She has" : "Each has") : `${emailed} of them have`} an email about it.` : "";
  return { ok: true, message: `Added to ${where}.${told}` };
}

/** Answer on one thing in a room, with words, a file, or both. */
export async function replyInRoom(_prev: RoomState, form: FormData): Promise<RoomState> {
  const item = await roomItem(String(form.get("item_id") ?? ""));
  if (!item) return { error: "That isn't in the room anymore." };
  const found = await whoFor(item.member_id);
  if ("error" in found) return { error: found.error };
  const { who, her } = found;
  const body = z.string().trim().max(8000).parse(form.get("body") ?? "");
  const files = await readFiles(form, [`rooms/${her.id}/`], 1);
  if ("error" in files) return { error: files.error };
  const file = files[0];
  if (!body && !file) return { error: "Write a few words or add a file first." };
  await sql`
    insert into room_replies (item_id, from_leah, body, file_path, file_name)
    values (${item.id}, ${who.leah}, ${body}, ${file?.path ?? null}, ${file?.name ?? null})`;
  await sql`update room_items set updated_at = now() where id = ${item.id}`;
  await tell(who, her, "answered", item.title, item.is_task);
  refresh(her.id);
  return { ok: true, message: who.leah ? `Sent to ${her.first_name}.` : "Sent to Leah." };
}

/** Tick something done, or open it again. She or Leah can. */
export async function setRoomItemDone(itemId: string, done: boolean): Promise<RoomState> {
  const item = await roomItem(itemId);
  if (!item) return { error: "That isn't in the room anymore." };
  const found = await whoFor(item.member_id);
  if ("error" in found) return { error: found.error };
  await sql`update room_items set done_at = case when ${done} then now() else null end, updated_at = now() where id = ${item.id}`;
  refresh(item.member_id);
  return { ok: true, message: done ? "Done. Leah can see it." : "Opened again." };
}

/** Change the words on something. Leah can change anything she added; a woman, what she added. */
export async function editRoomItem(_prev: RoomState, form: FormData): Promise<RoomState> {
  const item = await roomItem(String(form.get("item_id") ?? ""));
  if (!item) return { error: "That isn't in the room anymore." };
  const found = await whoFor(item.member_id);
  if ("error" in found) return { error: found.error };
  if (item.from_leah !== found.who.leah) return { error: found.who.leah ? "She added this one, so it stays as she wrote it." : "Leah added this one." };
  const title = z.string().trim().min(1).max(160).safeParse(form.get("title"));
  if (!title.success) return { error: "Give it a title." };
  const body = z.string().trim().max(8000).parse(form.get("body") ?? "");
  const link = linkSchema.safeParse(form.get("link") ?? "");
  if (!link.success) return { error: link.error.issues[0].message };
  const isTask = found.who.leah ? form.get("is_task") === "on" : item.is_task;
  await sql`
    update room_items set title = ${title.data}, body = ${body}, link = ${link.data || null}, is_task = ${isTask},
      done_at = case when ${isTask} then done_at else null end, updated_at = now()
    where id = ${item.id}`;
  refresh(item.member_id);
  return { ok: true, message: "Saved." };
}

/** Take something out, with its answers and files. Leah can take out anything; a woman, what she added. */
export async function removeRoomItem(itemId: string): Promise<RoomState> {
  const item = await roomItem(itemId);
  if (!item) return { error: "That isn't in the room anymore." };
  const found = await whoFor(item.member_id);
  if ("error" in found) return { error: found.error };
  if (!found.who.leah && item.from_leah) return { error: "Leah added this one, so it stays. Tick it done instead." };
  const files = await sql<{ p: string }[]>`
    select file_path as p from room_files where item_id = ${item.id}
    union all select file_path from room_replies where item_id = ${item.id} and file_path is not null`;
  await sql`delete from room_items where id = ${item.id}`;
  // A file Leah shared into several rooms stays for the others until the last one is taken out.
  for (const f of await unusedRoomFiles(files.map((x) => x.p))) await deleteFile(f).catch(() => undefined);
  refresh(item.member_id);
  return { ok: true, message: "Taken out." };
}
