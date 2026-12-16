import "server-only";
import { sql } from "../db";
import { env, loungeUrl } from "../env";
import { createLoginLink } from "../auth";
import { sendEmail } from "../email/send";
import { coachingInvitationEmail, courseInvitationEmail, invitationEmail, teamInvitationEmail } from "../email/templates";
import { courseTitlesFor } from "./courses";
import type { Member } from "../types";

export const ASSESSMENT_URL = () => `${env.appUrl}/assessment`;

export type NewMember = {
  firstName: string;
  lastName: string;
  email: string;
  level: "becoming" | "legacy" | "concierge";
  /** "client" for someone who takes Leah's courses without being in the Lounge. */
  role?: "member" | "client";
  paymentPlan?: "full" | "3" | "6" | "12";
  honorific?: string;
  checkoutRef?: string | null;
  timeZone?: string;
};

/**
 * Create (or find) a member from an enrollment. Safe to call twice with the same email or
 * checkout reference: the second call returns the existing member and sends nothing new.
 */
export async function createMember(input: NewMember): Promise<{ member: Member; created: boolean }> {
  const email = input.email.trim().toLowerCase();
  const existing = await sql<Member[]>`
    select * from members where lower(email) = ${email}
       or (${input.checkoutRef ?? null}::text is not null and checkout_ref = ${input.checkoutRef ?? null})
    limit 1`;
  if (existing.length) return { member: existing[0], created: false };

  const [member] = await sql<Member[]>`
    insert into members (honorific, first_name, last_name, email, level, role, payment_plan, checkout_ref, time_zone)
    values (${input.honorific ?? ""}, ${input.firstName.trim()}, ${input.lastName.trim()}, ${email}, ${input.level}, ${input.role ?? "member"},
            ${input.paymentPlan ?? "full"}, ${input.checkoutRef ?? null}, ${input.timeZone ?? "America/Chicago"})
    returning *`;
  await sql`insert into notification_settings (member_id) values (${member.id}) on conflict do nothing`;
  await attachAssessments(member.id, email);
  return { member, created: true };
}

/** If she took the Capacity Assessment with this email, connect those results to her record. */
export async function attachAssessments(memberId: string, email: string): Promise<number> {
  const rows = await sql`
    update assessments set member_id = ${memberId}
    where member_id is null and lower(email) = ${email.toLowerCase()}
    returning id`;
  return rows.length;
}

export async function hasAssessment(memberId: string): Promise<boolean> {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from assessments where member_id = ${memberId}`;
  return n > 0;
}

/** The invitation for her, with a fresh link to choose her password (the email Leah sends, or the link she copies). */
export async function invitationFor(member: Member): Promise<{ link: string; mail: ReturnType<typeof invitationEmail>; kind: "invitation" | "course_invitation" }> {
  const link = await createLoginLink(member.id, "invitation");
  if (member.role === "admin") {
    return { link, kind: "invitation", mail: teamInvitationEmail({ firstName: member.first_name, email: member.email, link }) };
  }
  if (member.role === "client") {
    const courses = await courseTitlesFor(member);
    const groups = (await sql<{ name: string }[]>`
      select g.name from coaching_group_members gm join coaching_groups g on g.id = gm.group_id
      where gm.member_id = ${member.id} and not g.archived order by g.created_at`).map((g) => g.name);
    if (!courses.length && (member.coaching || groups.length)) {
      return { link, kind: "course_invitation", mail: coachingInvitationEmail({ firstName: member.first_name, email: member.email, link, coaching: member.coaching, groups }) };
    }
    return { link, kind: "course_invitation", mail: courseInvitationEmail({ firstName: member.first_name, email: member.email, link, courses }) };
  }
  const needsAssessment = member.role === "member" && !(await hasAssessment(member.id));
  return {
    link,
    kind: "invitation",
    mail: invitationEmail({ firstName: member.first_name, email: member.email, link, needsAssessment, assessmentUrl: ASSESSMENT_URL() }),
  };
}

/** Send (or resend) her invitation: her username and a link to choose her password. */
export async function sendInvitation(member: Member, opts: { resend?: boolean } = {}): Promise<boolean> {
  const { mail, kind } = await invitationFor(member);
  const sent = await sendEmail({
    to: member.email,
    memberId: member.id,
    kind,
    dedupeKey: opts.resend ? undefined : `invitation:${member.id}`,
    ...mail,
  });
  if (sent) await sql`update members set invited_at = now() where id = ${member.id}`;
  return sent;
}

export async function listMembers(opts: { includeAdmin?: boolean } = {}): Promise<Member[]> {
  return sql<Member[]>`
    select * from members
    where status <> 'paused' and (${opts.includeAdmin ?? false} or role = 'member')
    order by first_name, last_name`;
}

export async function getMember(id: string): Promise<Member | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await sql<Member[]>`select * from members where id = ${id}`;
  return rows[0] ?? null;
}

export { loungeUrl };
