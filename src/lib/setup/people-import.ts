// Adding people from Leah's member list, shared by the paste box in People and invitations and by
// the deploy (MEMBER_LIST in Vercel), so both bring a woman in exactly the same way. It takes the
// database as an argument and has no server only imports, so the deploy's seed script can use it.
import { createHash } from "node:crypto";
import type { Sql } from "postgres";
import { parsePeopleText, type ListPerson } from "../people-lines";
import { pairKind } from "./people-check";
import type { Member } from "../types";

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

/** If she took the Capacity Assessment with this email, connect those results to her record. */
export async function attachAssessmentsWith(sql: Sql, memberId: string, email: string): Promise<number> {
  const rows = await sql`
    update assessments set member_id = ${memberId}
    where member_id is null and lower(email) = ${email.toLowerCase()}
    returning id`;
  return rows.length;
}

/**
 * Create (or find) a member. Safe to call twice with the same email or checkout reference: the
 * second call returns the existing member and changes nothing.
 */
export async function insertMember(sql: Sql, input: NewMember): Promise<{ member: Member; created: boolean }> {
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
  await attachAssessmentsWith(sql, member.id, email);
  return { member, created: true };
}

/**
 * What her member list adds beyond name and email: her scores (as an assessment Leah entered, once),
 * and her true north and word for the year (only where the Desk doesn't have them already, so an
 * edit Leah made in the Lounge is never undone by adding the list again). Returns whether anything was filled.
 */
export async function fillFromList(sql: Sql, memberId: string, p: ListPerson): Promise<boolean> {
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

/** `twins`: women left out because they look like someone already here under another email. */
export type MemberListImport = { added: number; already: number; filled: number; held: number; unreadable: number; twins: number; at: string };

/** The settings row that remembers the last member list the deploy brought in. */
export const MEMBER_LIST_SETTING = "member_list_import";

/**
 * MEMBER_LIST in Vercel holds rows copied from Leah's member list (header row included), as they are
 * or as "base64:" and the same text encoded, so tabs and line breaks survive the settings page.
 */
export function readMemberListSetting(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  if (value.startsWith("base64:")) return Buffer.from(value.slice(7).trim(), "base64").toString("utf8");
  return value;
}

/**
 * Brings each woman marked as in on Leah's member list into the Lounge at her own level, with her
 * scores, true north and word for the year. Nobody is emailed: Leah sends the invitations from People
 * and invitations when she's ready. Runs once for each version of the list, so someone Leah later
 * takes out isn't brought back by the next deploy. Returns null when this version was already added.
 *
 * A woman is never brought in a second time under another email. If her email on the list belonged
 * to a record that was since brought together with another, her list details go to the record that
 * stayed. If her name matches someone already here under a different email, she is left out and
 * counted, for Leah to add by hand if she really is someone new.
 */
export async function importMemberList(sql: Sql, text: string, today = new Date()): Promise<MemberListImport | null> {
  const hash = createHash("sha256").update(text.trim()).digest("hex");
  const [last] = await sql<{ value: { hash?: string } }[]>`select value from settings where key = ${MEMBER_LIST_SETTING}`;
  if (last?.value?.hash === hash) return null;

  const { people, problems, held } = parsePeopleText(text, today);
  const result: MemberListImport = { added: 0, already: 0, filled: 0, held: held.length, unreadable: problems.length, twins: 0, at: today.toISOString() };
  // Who was here before this list, so a list never holds back one of its own.
  const here = await sql<{ id: string; first_name: string; last_name: string; email: string }[]>`
    select id, first_name, last_name, lower(email) as email from members where role <> 'admin'`;
  const known = new Set(here.map((h) => h.email));
  for (const p of people) {
    const email = p.email.trim().toLowerCase();
    if (!known.has(email)) {
      const [stayed] = await sql<{ id: string; role: string }[]>`
        select m.id, m.role from merged_people mp join members m on m.id = mp.kept_id
        where lower(mp.removed->>'email') = ${email} order by mp.merged_at desc limit 1`;
      if (stayed) {
        result.already++;
        if (stayed.role === "member" && (await fillFromList(sql, stayed.id, p))) result.filled++;
        continue;
      }
      if (here.some((h) => pairKind({ id: "new", first_name: p.firstName, last_name: p.lastName, email }, h))) {
        result.twins++;
        continue;
      }
    }
    const { member, created } = await insertMember(sql, {
      honorific: p.honorific,
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      level: p.level ?? "becoming",
      role: "member",
    });
    if (member.role === "admin") continue;
    if (created) result.added++;
    else result.already++;
    if (member.role === "member" && (await fillFromList(sql, member.id, p))) result.filled++;
  }
  // Only the counts are kept, never the list itself.
  await sql`
    insert into settings (key, value, updated_at) values (${MEMBER_LIST_SETTING}, ${sql.json({ hash, ...result })}, now())
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  return result;
}
