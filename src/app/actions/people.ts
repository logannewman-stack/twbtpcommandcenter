"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createLoginLink, isLeah, requireAdmin, requireLeah } from "@/lib/auth";
import { sql } from "@/lib/db";
import { tellPeopleAboutCourse } from "@/lib/data/course-mail";
import { attachAssessments, getMember, createMember, sendInvitation } from "@/lib/data/members";
import { env } from "@/lib/env";
import { parsePeopleText } from "@/lib/people-lines";
import { APART_SETTING, apartPairs, findDoubles, pairKey, pairKind, peopleRows } from "@/lib/setup/people-check";
import { fillFromList } from "@/lib/setup/people-import";
import { cameOverWords, mergePeople } from "@/lib/setup/people-merge";
import type { DeskState } from "./desk";

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

function refresh() {
  revalidatePath("/desk/people");
  revalidatePath("/desk/courses", "layout");
  revalidatePath("/desk");
}

/** `twins`: people held back because they look like someone already here, and who they look like. */
export type InviteState = DeskState & { problems?: string[]; problemLines?: string[]; twins?: { name: string; like: string }[] };

/**
 * Adds several people at once (one per line), gives them any courses Leah chose, and sends each
 * new person her invitation: her username and a link to choose her password.
 */
export async function invitePeople(_prev: InviteState, form: FormData): Promise<InviteState> {
  await requireAdmin();
  const parsed = parsePeopleText(String(form.get("people") ?? ""));
  const { problems, held } = parsed;
  const problemLines = [...parsed.problemLines];
  // Someone new who looks like a woman already here under another email is held back, so nobody
  // ends up in twice. Leah says "add anyway" when they really are two people.
  const twins: { name: string; like: string }[] = [];
  let people = parsed.people;
  if (people.length && form.get("add_anyway") !== "on") {
    const here = await sql<{ id: string; first_name: string; last_name: string; email: string }[]>`
      select id, first_name, last_name, lower(email) as email from members where role <> 'admin'`;
    const known = new Set(here.map((h) => h.email));
    people = people.filter((p) => {
      if (known.has(p.email.toLowerCase())) return true;
      const like = here.find((h) => pairKind({ id: "new", first_name: p.firstName, last_name: p.lastName, email: p.email }, h));
      if (!like) return true;
      twins.push({ name: `${p.firstName} ${p.lastName}`.trim(), like: `${like.first_name} ${like.last_name}`.trim() + ` (${like.email})` });
      problemLines.push(p.line ?? `${p.firstName} ${p.lastName}, ${p.email}`);
      return false;
    });
  }
  const twinNote = twins.length
    ? `${twins.length === 1 ? `${twins[0].name} looks like someone already here, ${twins[0].like}, so she wasn't added again` : `${twins.length} of them look like women already here, so they weren't added again`}.`
    : "";
  const heldNote = held.length
    ? `Held back until they're in: ${held.length <= 3 ? held.map((h) => h.name).join(", ").replace(/, ([^,]*)$/, " and $1") : `${held.slice(0, 2).map((h) => h.name).join(", ")} and ${held.length - 2} more`} (their Status says ${held[0].status.toLowerCase()}${held.some((h) => h.status !== held[0].status) ? " or similar" : ""}).`
    : "";
  if (!people.length && twins.length) return { error: "Nobody was added yet.", twins, problems: problems.length ? problems : undefined };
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
  const coaching = form.get("coaching") === "on";
  const groupId = String(form.get("group_id") ?? "");
  const [group] = isId(groupId) ? await sql<{ id: string; name: string }[]>`select id, name from coaching_groups where id = ${groupId} and not archived` : [];
  if (kind === "client" && !courses.length && !coaching && !group) {
    return { error: "Choose a course, coaching or a group for them, so there's something waiting when they come in." };
  }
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
    if (member.role === "member" && (await fillFromList(sql, member.id, p))) filled++;
  }
  const everyone = [...newIds, ...oldIds];
  // Coaching and a group come before the invitations go out, so each invitation says what's waiting.
  if (coaching && everyone.length) await sql`update members set coaching = true where id = any(${everyone}::uuid[])`;
  if (group && everyone.length) {
    await sql`insert into coaching_group_members (group_id, member_id)
              select ${group.id}, id from members where id = any(${everyone}::uuid[]) and role <> 'admin'
              on conflict do nothing`;
  }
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
  let firstInvites = 0;
  if (send) {
    // New people get their invitation, which lists their courses.
    for (const id of newIds) {
      const m = await getMember(id);
      if (m && (await sendInvitation(m))) sent++;
      else failed++;
    }
    // Someone already here who was never invited (she came in from the member list, say) gets hers
    // now. Anyone who was invited before is left alone: Resend invitation is next to her name.
    const waiting = oldIds.length
      ? await sql<{ id: string }[]>`
          select m.id from members m
          where m.id = any(${oldIds}::uuid[]) and m.invited_at is null and m.status <> 'paused'
            and not exists (select 1 from member_passwords p where p.member_id = m.id)`
      : [];
    for (const { id } of waiting) {
      const m = await getMember(id);
      if (m && (await sendInvitation(m))) firstInvites++;
      else failed++;
    }
    sent += firstInvites;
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
  if (coaching && everyone.length) message += ` One on one coaching is on, so ${everyone.length === 1 ? "they have" : "each has"} a private line with you.`;
  if (group && everyone.length) message += ` ${everyone.length === 1 ? "They're" : "They're all"} in ${group.name}.`;
  if (filled) message += ` Scores, true north and word for the year filled in for ${filled === 1 ? "one woman" : `${filled} women`}.`;
  if (heldNote) message += ` ${heldNote}`;
  if (twinNote) message += ` ${twinNote}`;
  if (wantsSend && !env.canSendEmail) {
    message += " Email isn't set up yet, so no invitations went out. Use Copy join link next to each name below and send it yourself.";
  } else if (send) {
    if (sent) message += ` ${sent === 1 ? "One email" : `${sent} emails`} went out${env.demo ? " (in the preview they show as sent, but nothing leaves the site)" : ""}.`;
    if (failed) message += ` ${failed === 1 ? "One invitation" : `${failed} invitations`} couldn't be sent. Use Copy join link next to their names.`;
    if (firstInvites) message += ` ${firstInvites === 1 ? "One of them was already here but had never been invited, so her invitation went out now" : `${firstInvites} of them were already here but had never been invited, so their invitations went out now`}.`;
    if (!sent && !failed) message += already.length ? " No new emails went out: everyone here was invited before. To send one again, use Resend invitation next to her name." : " No new emails were needed.";
  } else if (added.length) {
    message += " Send their invitations below when you're ready.";
  }
  if (courses.some((c) => c.status === "draft")) message += " A course you chose is still a draft; they'll see it once you publish.";
  refresh();
  if (coaching) revalidatePath("/private");
  return {
    ok: true,
    message,
    problems: problems.length ? problems : undefined,
    problemLines: problemLines.length ? problemLines : undefined,
    twins: twins.length ? twins : undefined,
  };
}

// One woman, in once ----------------------------------------------------------------------------

/**
 * A woman who is in twice (two emails): keep this record and bring everything from the others
 * into it. Only records the Lounge itself sees as one woman can be brought together.
 */
export async function keepOne(keepId: string, goIds: string[]): Promise<DeskState> {
  const me = await requireAdmin();
  if (env.demo) return { error: "The sample women in the preview stay as they are." };
  if (!isId(keepId) || !goIds.length || goIds.some((id) => !isId(id) || id === keepId)) return { error: "We couldn't find them." };
  const rows = await peopleRows(sql);
  const group = findDoubles(rows.filter((r) => r.status !== "paused"), await apartPairs(sql)).find((d) => d.ids.includes(keepId));
  if (!group || goIds.some((id) => !group.ids.includes(id))) return { error: "Those two no longer look like the same woman. Refresh the page and look again." };
  const keep = rows.find((r) => r.id === keepId)!;
  const moved: Record<string, number> = {};
  let otherLevel: string | null = null;
  let level: string | null = null;
  try {
    for (const goId of goIds) {
      const out = await mergePeople(sql, keepId, goId, me.id);
      for (const [table, n] of Object.entries(out.moved)) moved[table] = (moved[table] ?? 0) + n;
      level = out.level;
      otherLevel = out.otherLevel ?? otherLevel;
    }
  } catch (err) {
    console.error("[people:keepOne]", err);
    return { error: "That didn't go through, and nothing was changed. Please try again." };
  }
  refresh();
  revalidatePath("/", "layout");
  const words = cameOverWords(moved);
  let message = `${keep.first_name} is in once now, and signs in with ${keep.email}.`;
  if (words) message += ` ${words.charAt(0).toUpperCase()}${words.slice(1)} came over.`;
  if (otherLevel && level) message += ` Her two records had different levels, so she has the higher one. Change it on Leah's Desk if that's not right.`;
  return { ok: true, message };
}

/** Leah says these are two different women, so the Lounge stops asking about them. */
export async function twoDifferentWomen(ids: string[]): Promise<DeskState> {
  await requireAdmin();
  if (ids.length < 2 || ids.some((id) => !isId(id))) return { error: "We couldn't find them." };
  const pairs = await apartPairs(sql);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.add(pairKey(ids[i], ids[j]));
  await sql`
    insert into settings (key, value, updated_at) values (${APART_SETTING}, ${sql.json({ pairs: [...pairs] })}, now())
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  refresh();
  return { ok: true, message: "Noted. They stay as two different women." };
}

/** Capacity Assessment results that came in under an email nobody here uses: these are hers. */
export async function attachScores(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  const member = await getMember(String(form.get("member_id") ?? ""));
  if (!email.success || !member || member.role === "admin") return { error: "Choose whose scores these are." };
  const n = await attachAssessments(member.id, email.data);
  if (!n) return { error: "Those scores are already with someone." };
  refresh();
  revalidatePath(`/desk/women/${member.id}`);
  return { ok: true, message: `Those scores are with ${member.first_name} now.` };
}

/**
 * A fresh join link for one person, without sending any email: for when Leah would rather send it
 * herself, by text or from her own inbox. It opens the page where they choose a password.
 */
export async function joinLinkFor(memberId: string): Promise<{ ok: boolean; link?: string; error?: string }> {
  const me = await requireAdmin();
  const member = await getMember(memberId);
  // A join link signs someone in, so only Leah makes one for her team, and nobody for an admin who sees everything.
  if (!member || (member.role === "admin" && !(member.team && isLeah(me)))) return { ok: false, error: "We couldn't find them." };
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

// Leah's team ------------------------------------------------------------------------------------

/**
 * Adds someone to Leah's team: they see Leah's Desk, Courses, and People and invitations, but not
 * the private lines, notes shared with Leah, or the names on posts made without a name.
 */
export async function addTeammate(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireLeah();
  const first = z.string().trim().min(1).max(60).safeParse(form.get("first_name"));
  if (!first.success) return { error: "Please add a first name." };
  const last = z.string().trim().max(60).parse(form.get("last_name") ?? "");
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "Please check the email." };
  const [existing] = await sql<{ id: string; role: string; team: boolean; first_name: string }[]>`
    select id, role, team, first_name from members where lower(email) = ${email.data}`;
  if (existing && existing.role !== "admin") {
    return { error: `${existing.first_name} already has an account with that email as a ${existing.role === "client" ? "course client" : "Lounge member"}. Use a different email for the team.` };
  }
  if (existing && !existing.team) return { error: "That email already sees everything." };
  let id = existing?.id;
  if (!id) {
    const [row] = await sql<{ id: string }[]>`
      insert into members (first_name, last_name, email, role, team, level, status)
      values (${first.data}, ${last}, ${email.data}, 'admin', true, 'concierge', 'invited')
      returning id`;
    id = row.id;
    await sql`insert into notification_settings (member_id) values (${id}) on conflict do nothing`;
  } else {
    await sql`update members set status = case when status = 'paused' then 'active' else status end where id = ${id}`;
  }
  let message = `${first.data} is on your team.`;
  if (form.get("send") === "on") {
    if (!env.canSendEmail) message += " Email isn't set up yet, so use Copy join link and send it yourself.";
    else {
      const m = await getMember(id);
      message += m && (await sendInvitation(m)) ? " Their invitation is on its way." : " The invitation didn't go out; use Copy join link.";
    }
  }
  refresh();
  return { ok: true, message };
}

/** Takes someone off the team: they can't sign in any more. Nothing they did is removed. */
export async function pauseTeammate(memberId: string): Promise<DeskState> {
  await requireLeah();
  const m = await getMember(memberId);
  if (!m || m.role !== "admin" || !m.team) return { error: "We couldn't find them on your team." };
  await sql`update members set status = 'paused' where id = ${m.id}`;
  await sql`delete from sessions where member_id = ${m.id}`;
  refresh();
  return { ok: true, message: `${m.first_name} is off the team and can't sign in. Add them again anytime.` };
}
