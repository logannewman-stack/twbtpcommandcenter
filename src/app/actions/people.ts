"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createLoginLink, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { tellPeopleAboutCourse } from "@/lib/data/course-mail";
import { getMember, createMember, sendInvitation } from "@/lib/data/members";
import { env } from "@/lib/env";
import { parsePeopleText, type ListPerson } from "@/lib/people-lines";
import type { DeskState } from "./desk";

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

function refresh() {
  revalidatePath("/desk/people");
  revalidatePath("/desk/courses", "layout");
  revalidatePath("/desk");
}

export type InviteState = DeskState & { problems?: string[]; problemLines?: string[] };

/**
 * What her member list adds beyond name and email: her scores (as an assessment Leah entered, once),
 * and her true north and word for the year (only where the Desk doesn't have them already, so an
 * edit Leah made in the Lounge is never undone by pasting the list again). Returns what was filled.
 */
async function fillFromList(memberId: string, p: ListPerson): Promise<boolean> {
  let filled = false;
  if (p.scores) {
    const s = p.scores;
    const same = await sql`
      select 1 from assessments where member_id = ${memberId}
        and energy = ${s.energy} and emotional = ${s.emotional} and decision = ${s.decision}
        and leadership = ${s.leadership} and relationship = ${s.relationship}
      limit 1`;
    if (!same.length) {
      await sql`
        insert into assessments (member_id, email, taken_at, source, energy, emotional, decision, leadership, relationship)
        values (${memberId}, ${p.email}, ${p.takenOn ?? new Date()}, 'leah', ${s.energy}, ${s.emotional}, ${s.decision}, ${s.leadership}, ${s.relationship})`;
      filled = true;
    }
  }
  if (p.trueNorth || p.word) {
    const rows = await sql`
      insert into blueprints (member_id, true_north, word) values (${memberId}, ${p.trueNorth ?? null}, ${p.word ?? null})
      on conflict (member_id) do update set
        true_north = coalesce(blueprints.true_north, excluded.true_north),
        word = coalesce(blueprints.word, excluded.word),
        updated_at = now()
      where (blueprints.true_north is null and excluded.true_north is not null)
         or (blueprints.word is null and excluded.word is not null)
      returning member_id`;
    if (rows.length) filled = true;
  }
  return filled;
}

/**
 * Adds several people at once (one per line), gives them any courses Leah chose, and sends each
 * new person her invitation: her username and a link to choose her password.
 */
export async function invitePeople(_prev: InviteState, form: FormData): Promise<InviteState> {
  await requireAdmin();
  const { people, problems, problemLines, held } = parsePeopleText(String(form.get("people") ?? ""));
  const heldNote = held.length
    ? `Held back until they're in: ${held.length <= 3 ? held.map((h) => h.name).join(", ").replace(/, ([^,]*)$/, " and $1") : `${held.slice(0, 2).map((h) => h.name).join(", ")} and ${held.length - 2} more`} (their Status says ${held[0].status.toLowerCase()}${held.some((h) => h.status !== held[0].status) ? " or similar" : ""}).`
    : "";
  if (!people.length) {
    if (heldNote && !problems.length) return { error: `${heldNote} No one else was on the list.` };
    return {
      error: problems.length
        ? `We couldn't find an email for ${problems.length === 1 ? problems[0] : `${problems.length} of those lines`}. Write one person per line: name, then email.${heldNote ? ` ${heldNote}` : ""}`
        : "Add at least one person.",
      problems: problems.length ? problems : undefined,
      problemLines: problems.length ? problemLines : undefined,
    };
  }
  if (people.length > 300) return { error: "That's a lot at once. Please add up to 300 people at a time." };
  const kind = form.get("kind") === "member" ? "member" : "client";
  const level = z.enum(["becoming", "legacy", "concierge"]).catch("becoming").parse(form.get("level"));
  const courseIds = form.getAll("course_ids").map(String).filter(isId);
  const courses = courseIds.length
    ? await sql<{ id: string; title: string; status: string }[]>`select id, title, status from courses where id = any(${courseIds}::uuid[])`
    : [];
  if (kind === "client" && !courses.length) return { error: "Choose at least one course for them, so there's something waiting when they come in." };
  const wantsSend = form.get("send") === "on";
  const send = wantsSend && env.canSendEmail;

  const added: string[] = [];
  const already: string[] = [];
  const skipped: string[] = [];
  const newIds: string[] = [];
  const oldIds: string[] = [];
  let filled = 0;
  for (const p of people) {
    // A level on her row (from the member list) wins over the one chosen in the form.
    const ownLevel = kind === "member" ? (p.level ?? level) : level;
    const { member, created } = await createMember({ honorific: p.honorific, firstName: p.firstName, lastName: p.lastName, email: p.email, level: ownLevel, role: kind });
    if (member.role === "admin") {
      skipped.push(member.first_name);
      continue;
    }
    (created ? added : already).push(member.first_name);
    (created ? newIds : oldIds).push(member.id);
    if (member.role === "member" && (await fillFromList(member.id, p))) filled++;
  }
  const everyone = [...newIds, ...oldIds];
  for (const c of courses) {
    if (everyone.length) {
      await sql`
        insert into course_grants (course_id, member_id)
        select ${c.id}, id from members where id = any(${everyone}::uuid[])
        on conflict do nothing`;
    }
  }

  let sent = 0;
  let failed = 0;
  if (send) {
    // New people get their invitation, which lists their courses.
    for (const id of newIds) {
      const m = await getMember(id);
      if (m && (await sendInvitation(m))) sent++;
      else failed++;
    }
    // People already here hear about any published course that's new to them.
    for (const c of courses.filter((c) => c.status === "published")) {
      if (oldIds.length) sent += (await tellPeopleAboutCourse(c.id, oldIds)).sent;
    }
  }

  const list = (names: string[]) => (names.length <= 3 ? names.join(", ").replace(/, ([^,]*)$/, " and $1") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);
  const bits: string[] = [];
  if (added.length) bits.push(`${added.length === 1 ? `${added[0]} is` : `${added.length} people are`} added`);
  if (already.length) bits.push(`${list(already)} ${already.length === 1 ? "was" : "were"} already here${courses.length ? " and now " + (already.length === 1 ? "has" : "have") + " the course" + (courses.length === 1 ? "" : "s") : ""}`);
  if (skipped.length) bits.push(`${list(skipped)} ${skipped.length === 1 ? "is" : "are"} on your team, so left as is`);
  let message = `${bits.join(". ")}.`;
  if (filled) message += ` Scores, true north and word for the year filled in for ${filled === 1 ? "one woman" : `${filled} women`}.`;
  if (heldNote) message += ` ${heldNote}`;
  if (wantsSend && !env.canSendEmail) {
    message += " Email isn't set up yet, so no invitations went out. Use Copy join link next to each name below and send it yourself.";
  } else if (send) {
    if (sent) message += ` ${sent === 1 ? "One email" : `${sent} emails`} went out${env.demo ? " (in the preview they show as sent, but nothing leaves the site)" : ""}.`;
    if (failed) message += ` ${failed === 1 ? "One invitation" : `${failed} invitations`} couldn't be sent. Use Copy join link next to their names.`;
    if (!sent && !failed) message += " No new emails were needed.";
  } else if (added.length) {
    message += " Send their invitations below when you're ready.";
  }
  if (courses.some((c) => c.status === "draft")) message += " A course you chose is still a draft; they'll see it once you publish.";
  refresh();
  return { ok: true, message, problems: problems.length ? problems : undefined, problemLines: problems.length ? problemLines : undefined };
}

/**
 * A fresh join link for one person, without sending any email: for when Leah would rather send it
 * herself, by text or from her own inbox. It opens the page where they choose a password.
 */
export async function joinLinkFor(memberId: string): Promise<{ ok: boolean; link?: string; error?: string }> {
  await requireAdmin();
  const member = await getMember(memberId);
  if (!member || member.role === "admin") return { ok: false, error: "We couldn't find them." };
  if (member.status === "paused") return { ok: false, error: `${member.first_name} is paused. Unpause them first.` };
  const link = await createLoginLink(member.id, "invitation");
  await sql`update members set invited_at = coalesce(invited_at, now()) where id = ${member.id}`;
  refresh();
  return { ok: true, link };
}

/** Name, email and whether a course client can come in. */
export async function updateClient(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const member = await getMember(String(form.get("id") ?? ""));
  if (!member || member.role !== "client") return { error: "We couldn't find them." };
  const first = z.string().trim().min(1).max(60).safeParse(form.get("first_name"));
  if (!first.success) return { error: "Please add a first name." };
  const last = z.string().trim().max(60).parse(form.get("last_name") ?? "");
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "Please check the email." };
  const paused = form.get("paused") === "on";
  const clash = await sql`select 1 from members where lower(email) = ${email.data} and id <> ${member.id}`;
  if (clash.length) return { error: "Someone else already uses that email." };
  const status = paused ? "paused" : member.status === "paused" ? "active" : member.status;
  await sql`update members set first_name = ${first.data}, last_name = ${last}, email = ${email.data}, status = ${status} where id = ${member.id}`;
  if (paused) await sql`delete from sessions where member_id = ${member.id}`;
  refresh();
  return { ok: true, message: paused ? `Saved. ${first.data} can't sign in while paused.` : "Saved." };
}

/** Moves a course client into the Owners' Lounge at a level (for when she enrolls in the year). */
export async function welcomeToLounge(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const member = await getMember(String(form.get("id") ?? ""));
  if (!member || member.role !== "client") return { error: "We couldn't find them." };
  const lv = z.enum(["becoming", "legacy", "concierge"]).safeParse(form.get("level"));
  if (!lv.success) return { error: "Choose her level." };
  await sql`update members set role = 'member', level = ${lv.data} where id = ${member.id}`;
  refresh();
  revalidatePath("/", "layout");
  return { ok: true, message: `${member.first_name} is in the Owners' Lounge now, with her courses still waiting.` };
}
