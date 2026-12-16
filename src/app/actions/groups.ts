"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canWrite, requireAdmin, requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { openGroup } from "@/lib/data/groups";
import type { DeskState } from "./desk";

// Groups and one on one coaching: Leah (and her team) start groups, put people in them and turn
// coaching on; the people in a group write on its Table.

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const Name = z.string().trim().min(1, "Give the group a name.").max(80, "Keep the name under 80 letters.");
const About = z.string().trim().max(400).catch("");
const Body = z.string().trim().min(1).max(5000);

function refresh(groupId?: string) {
  revalidatePath("/desk/people");
  revalidatePath("/", "layout");
  if (groupId) revalidatePath(`/groups/${groupId}`);
}

export async function createGroup(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const name = Name.safeParse(form.get("name"));
  if (!name.success) return { error: name.error.issues[0].message };
  const about = About.parse(form.get("about") ?? "");
  const [g] = await sql<{ id: string }[]>`insert into coaching_groups (name, about) values (${name.data}, ${about}) returning id`;
  refresh(g.id);
  return { ok: true, message: `${name.data} is ready. Add people from their row below, or as you invite them.` };
}

export async function updateGroup(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!isId(id)) return { error: "We couldn't find that group." };
  const name = Name.safeParse(form.get("name"));
  if (!name.success) return { error: name.error.issues[0].message };
  const about = About.parse(form.get("about") ?? "");
  const archived = form.get("archived") === "on";
  const rows = await sql`update coaching_groups set name = ${name.data}, about = ${about}, archived = ${archived} where id = ${id} returning id`;
  if (!rows.length) return { error: "We couldn't find that group." };
  refresh(id);
  return { ok: true, message: archived ? `${name.data} is closed. Its people no longer see it; you still can.` : "Saved." };
}

/**
 * One person's coaching and groups, from their row in People and invitations. Groups not ticked are
 * left; ticked ones are joined. Their posts stay in a group they leave.
 */
export async function setCoachingAndGroups(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!isId(id)) return { error: "We couldn't find them." };
  const [person] = await sql<{ first_name: string; role: string }[]>`select first_name, role from members where id = ${id}`;
  if (!person || person.role === "admin") return { error: "We couldn't find them." };
  const coaching = form.get("coaching") === "on";
  const groupIds = form.getAll("group_ids").map(String).filter(isId);
  await sql`update members set coaching = ${coaching} where id = ${id}`;
  await sql`delete from coaching_group_members where member_id = ${id} and not (group_id = any(${groupIds}::uuid[]))`;
  if (groupIds.length) {
    await sql`insert into coaching_group_members (group_id, member_id)
              select g.id, ${id} from coaching_groups g where g.id = any(${groupIds}::uuid[])
              on conflict do nothing`;
  }
  refresh();
  revalidatePath("/private");
  return { ok: true, message: `Saved for ${person.first_name}.` };
}

/** Puts several people in a group at once (used by the invitation form). */
export async function addToGroup(groupId: string, memberIds: string[]): Promise<void> {
  await requireAdmin();
  if (!isId(groupId) || !memberIds.length) return;
  await sql`insert into coaching_group_members (group_id, member_id)
            select ${groupId}, m.id from members m where m.id = any(${memberIds}::uuid[]) and m.role <> 'admin'
            on conflict do nothing`;
}

export type GroupPostState = { ok?: boolean; error?: string };

async function writer() {
  const me = await requireMember({ clients: true });
  if (!canWrite(me)) return { me, error: "Your year has wrapped, so this is read only now." };
  return { me, error: null };
}

export async function postInGroup(_prev: GroupPostState, form: FormData): Promise<GroupPostState> {
  const { me, error } = await writer();
  if (error) return { error };
  const group = await openGroup(String(form.get("group_id") ?? ""), me);
  if (!group || group.archived) return { error: "This group is closed." };
  const body = Body.safeParse(form.get("body"));
  if (!body.success) return { error: "Write a few words first." };
  await sql`insert into group_posts (group_id, member_id, body) values (${group.id}, ${me.id}, ${body.data})`;
  await sql`update coaching_group_members set seen_at = now() where group_id = ${group.id} and member_id = ${me.id}`;
  refresh(group.id);
  return { ok: true };
}

export async function replyInGroup(_prev: GroupPostState, form: FormData): Promise<GroupPostState> {
  const { me, error } = await writer();
  if (error) return { error };
  const postId = String(form.get("post_id") ?? "");
  if (!isId(postId)) return { error: "We couldn't find that post." };
  const [post] = await sql<{ group_id: string }[]>`select group_id from group_posts where id = ${postId}`;
  const group = post ? await openGroup(post.group_id, me) : null;
  if (!group || group.archived) return { error: "This group is closed." };
  const body = Body.safeParse(form.get("body"));
  if (!body.success) return { error: "Write a few words first." };
  await sql`insert into group_replies (post_id, member_id, body) values (${postId}, ${me.id}, ${body.data})`;
  await sql`update coaching_group_members set seen_at = now() where group_id = ${group.id} and member_id = ${me.id}`;
  refresh(group.id);
  return { ok: true };
}

/** She can take back her own post or reply; Leah and her team can take down any. */
export async function removeFromGroupTable(kind: "post" | "reply", id: string): Promise<DeskState> {
  const me = await requireMember({ clients: true });
  if (!isId(id)) return { error: "We couldn't find that." };
  const mine = me.role === "admin" ? sql`true` : sql`member_id = ${me.id}`;
  const rows =
    kind === "post"
      ? await sql<{ group_id: string }[]>`delete from group_posts where id = ${id} and ${mine} returning group_id`
      : await sql<{ group_id: string }[]>`
          delete from group_replies r using group_posts p
          where r.id = ${id} and p.id = r.post_id and ${me.role === "admin" ? sql`true` : sql`r.member_id = ${me.id}`}
          returning p.group_id`;
  if (!rows.length) return { error: "We couldn't find that." };
  refresh(rows[0].group_id);
  return { ok: true, message: kind === "post" ? "Taken down." : "Reply taken down." };
}
