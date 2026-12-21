// A count of where everyone stands: invited, delivered, come in, and anyone who seems to be in
// twice. Numbers only, never a name or an address, so it can be printed in a deploy log or on the
// status page. Takes the database as an argument so the deploy script can use it too.
import type { Sql } from "postgres";

export type PersonRow = {
  id: string;
  role: "member" | "client";
  status: string;
  created_at: Date;
  invited_at: Date | null;
  first_name: string;
  last_name: string;
  email: string;
  has_password: boolean;
  has_scores: boolean;
  /** Her latest invitation email, if one was ever sent. */
  invite_failed: boolean | null;
  invite_delivery: string | null;
};

export type InviteState = "came_in" | "delivered" | "on_its_way" | "not_reached" | "send_failed" | "link_by_hand" | "not_invited";

/** Where one person stands with her invitation. */
export function inviteState(p: Pick<PersonRow, "has_password" | "invited_at" | "invite_failed" | "invite_delivery">): InviteState {
  if (p.has_password) return "came_in";
  if (p.invite_failed === true) return "send_failed";
  if (p.invite_failed === false) {
    if (p.invite_delivery === "delivered") return "delivered";
    if (p.invite_delivery === "bounced" || p.invite_delivery === "complained" || p.invite_delivery === "failed") return "not_reached";
    return "on_its_way";
  }
  return p.invited_at ? "link_by_hand" : "not_invited";
}

/** Letters only, lower case: "Van Guilder", "VanGuilder" and "van-guilder" all read the same. */
export function nameKey(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export type DoubleKind = "same_name" | "same_address_name" | "close_name";
export type Double = { kind: DoubleKind; ids: string[] };

type Named = Pick<PersonRow, "id" | "first_name" | "last_name" | "email">;

/** How many single letter changes turn one word into the other (stops counting past `max`). */
export function lettersApart(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** The part of an email before the @, without dots or a "+tag". */
const mailbox = (email: string) => email.split("@")[0].replace(/\+.*$/, "").replace(/\./g, "").toLowerCase();

/** Why two records look like one woman, or null when they don't. */
export function pairKind(a: Named, b: Named): DoubleKind | null {
  const af = nameKey(a.first_name);
  const al = nameKey(a.last_name);
  const bf = nameKey(b.first_name);
  const bl = nameKey(b.last_name);
  if (!af || !bf) return null;
  if (al && af === bf && al === bl) return "same_name";
  // Her whole name typed into the first name box on one of them.
  if ((!al || !bl) && af + al === bf + bl && (af + al).length >= 6) return "same_name";
  // "Jen" and "Jennifer" are one woman's first name; "Jen" and "Jo" are not.
  const firstAlike = af === bf || (Math.min(af.length, bf.length) >= 3 && (af.startsWith(bf) || bf.startsWith(af)));
  if (!firstAlike) return null;
  const am = mailbox(a.email);
  if (am.length >= 4 && am === mailbox(b.email)) return "same_address_name";
  if (al && bl && (al === bl || (Math.min(al.length, bl.length) >= 4 && lettersApart(al, bl, 2) <= 2))) return "close_name";
  return null;
}

const KIND_ORDER: DoubleKind[] = ["same_name", "same_address_name", "close_name"];

/**
 * People who look like one person entered twice: the same first and last name under two emails,
 * the same name before the @ at two different places (her own email and the practice's, say), or
 * names that are a letter or a nickname apart. Two women who only share a first name are not
 * doubles. `apart` holds pairs Leah has said are two different women ("id id", smaller id first).
 */
export function findDoubles(people: Named[], apart: ReadonlySet<string> = new Set()): Double[] {
  const group = new Map<string, string>(people.map((p) => [p.id, p.id]));
  const find = (id: string): string => {
    let at = id;
    while (group.get(at) !== at) at = group.get(at)!;
    return at;
  };
  const kinds = new Map<string, DoubleKind>();
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      if (apart.has(pairKey(people[i].id, people[j].id))) continue;
      const kind = pairKind(people[i], people[j]);
      if (!kind) continue;
      const a = find(people[i].id);
      const b = find(people[j].id);
      const best = [kinds.get(a), kinds.get(b), kind].filter(Boolean).sort((x, y) => KIND_ORDER.indexOf(x!) - KIND_ORDER.indexOf(y!))[0]!;
      group.set(b, a);
      kinds.set(a, best);
    }
  }
  const byRoot = new Map<string, string[]>();
  for (const p of people) {
    const root = find(p.id);
    byRoot.set(root, [...(byRoot.get(root) ?? []), p.id]);
  }
  return [...byRoot.entries()].filter(([, ids]) => ids.length > 1).map(([root, ids]) => ({ kind: kinds.get(root) ?? "close_name", ids }));
}

/** One key for a pair of people, whichever way round they come. */
export const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

/** The settings row that holds the pairs Leah has said are two different women. */
export const APART_SETTING = "not_doubles";

export async function apartPairs(sql: Sql): Promise<Set<string>> {
  const rows = await sql<{ value: { pairs?: string[] } }[]>`select value from settings where key = ${APART_SETTING}`;
  return new Set(rows[0]?.value?.pairs ?? []);
}

/** Groups of people who share a first name but are different women (two Christinas, say). */
export function sharedFirstNames(people: Pick<PersonRow, "id" | "first_name">[], doubles: Double[]): number {
  const inDouble = new Set(doubles.flatMap((d) => d.ids));
  const byFirst = new Map<string, number>();
  for (const p of people) {
    if (inDouble.has(p.id)) continue;
    const k = nameKey(p.first_name);
    if (k) byFirst.set(k, (byFirst.get(k) ?? 0) + 1);
  }
  return [...byFirst.values()].filter((n) => n > 1).length;
}

export type PeopleCheck = {
  lounge: number;
  outside: number;
  paused: number;
  states: Record<InviteState, number>;
  doubles: Double[];
  sharedFirst: number;
  /** One line per double, with nothing that says who it is. */
  doubleNotes: string[];
};

export async function peopleRows(sql: Sql): Promise<PersonRow[]> {
  return sql<PersonRow[]>`
    select m.id, m.role, m.status, m.created_at, m.invited_at, m.first_name, m.last_name, lower(m.email) as email,
      exists (select 1 from member_passwords p where p.member_id = m.id) as has_password,
      exists (select 1 from assessments a where a.member_id = m.id) as has_scores,
      li.failed as invite_failed, li.delivery as invite_delivery
    from members m
    left join lateral (
      select (e.error is not null) as failed, e.delivery
      from email_log e
      where e.member_id = m.id and e.kind in ('invitation', 'course_invitation')
      order by e.sent_at desc limit 1
    ) li on true
    where m.role <> 'admin'
    order by m.created_at`;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

const KIND_WORDS: Record<DoubleKind, string> = {
  same_name: "same first and last name",
  same_address_name: "same name before the @",
  close_name: "names a letter or a nickname apart",
};

export function checkPeople(rows: PersonRow[], apart: ReadonlySet<string> = new Set()): PeopleCheck {
  const here = rows.filter((r) => r.status !== "paused");
  const states: Record<InviteState, number> = { came_in: 0, delivered: 0, on_its_way: 0, not_reached: 0, send_failed: 0, link_by_hand: 0, not_invited: 0 };
  for (const p of here) states[inviteState(p)]++;
  const doubles = findDoubles(here, apart);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const doubleNotes = doubles.map((d, i) => {
    const people = d.ids.map((id) => byId.get(id)!);
    const domains = new Set(people.map((p) => p.email.split("@")[1]));
    const each = people.map(
      (p, n) =>
        `${String.fromCharCode(65 + n)}: ${p.role === "member" ? "in the Lounge" : "outside the Lounge"}, added ${day(p.created_at)}, ${inviteState(p).replace(/_/g, " ")}, ${p.has_scores ? "has scores" : "no scores"}`,
    );
    return `Double ${i + 1} (${KIND_WORDS[d.kind]}, ${domains.size === 1 ? "emails at the same place" : "emails at different places"}): ${each.join("; ")}.`;
  });
  return {
    lounge: here.filter((r) => r.role === "member").length,
    outside: here.filter((r) => r.role === "client").length,
    paused: rows.length - here.length,
    states,
    doubles,
    sharedFirst: sharedFirstNames(here, doubles),
    doubleNotes,
  };
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The invitations, in a sentence or two of counts. */
export function invitationLine(c: PeopleCheck): { ok: boolean; detail: string } {
  const s = c.states;
  const total = c.lounge + c.outside;
  if (!total) return { ok: true, detail: "Nobody has been added yet." };
  const waiting = s.delivered + s.on_its_way;
  const bits = [`${n(total, "person", "people")} in all (${c.lounge} in the Lounge, ${c.outside} outside it)`, `${s.came_in} ${s.came_in === 1 ? "has" : "have"} come in`];
  if (waiting) bits.push(`${waiting} ${waiting === 1 ? "has" : "have"} an invitation waiting (${s.delivered} delivered to the inbox, ${s.on_its_way} sent and not confirmed yet)`);
  if (s.link_by_hand) bits.push(`${s.link_by_hand} ${s.link_by_hand === 1 ? "was" : "were"} given a link by hand`);
  if (s.not_invited) bits.push(`${s.not_invited} not invited yet`);
  const trouble = s.not_reached + s.send_failed;
  let detail = `${bits.join(". ")}.`;
  if (trouble) {
    detail += ` ${n(trouble, "invitation", "invitations")} did not reach an inbox (${s.not_reached} bounced or refused, ${s.send_failed} never left). Open People and invitations: the names are at the top.`;
  }
  return { ok: trouble === 0, detail };
}

/** Anyone in twice, as a count. */
export function doublesLine(c: PeopleCheck): { ok: boolean; detail: string } {
  if (!c.doubles.length) return { ok: true, detail: "Nobody is in twice." };
  const people = c.doubles.reduce((sum, d) => sum + d.ids.length, 0);
  return {
    ok: false,
    detail: `${n(c.doubles.length, "person looks", "people look")} to be in twice (${people} records). Open People and invitations to bring each pair together.`,
  };
}

/** Everything, for the deploy log. */
export function describePeopleCheck(c: PeopleCheck): string[] {
  const lines = [`People check. Invitations: ${invitationLine(c).detail}`, `People check. Doubles: ${doublesLine(c).detail}`];
  for (const note of c.doubleNotes) lines.push(`People check. ${note}`);
  if (c.sharedFirst) lines.push(`People check. ${n(c.sharedFirst, "first name is", "first names are")} shared by different people (not doubles, but they can look alike where only first names show).`);
  if (c.paused) lines.push(`People check. ${n(c.paused, "person is", "people are")} paused.`);
  return lines;
}
