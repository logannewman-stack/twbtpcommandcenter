import "server-only";
import { sql } from "../db";
import { env, loungeUrl } from "../env";
import { createLoginLink } from "../auth";
import { sendEmail } from "../email/send";
import { invitationEmail } from "../email/templates";
import type { Member } from "../types";

export const ASSESSMENT_URL = () => `${env.appUrl}/assessment`;

export type NewMember = {
  firstName: string;
  lastName: string;
  email: string;
  level: "becoming" | "legacy" | "concierge";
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
    insert into members (honorific, first_name, last_name, email, level, payment_plan, checkout_ref, time_zone)
    values (${input.honorific ?? ""}, ${input.firstName.trim()}, ${input.lastName.trim()}, ${email}, ${input.level},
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

/** Send (or resend) her invitation with a one tap sign in link. */
export async function sendInvitation(member: Member, opts: { resend?: boolean } = {}): Promise<boolean> {
  const link = await createLoginLink(member.id, "invitation");
  const needsAssessment = !(await hasAssessment(member.id));
  const mail = invitationEmail({ firstName: member.first_name, link, needsAssessment, assessmentUrl: ASSESSMENT_URL() });
  const sent = await sendEmail({
    to: member.email,
    memberId: member.id,
    kind: "invitation",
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
