// Bringing two records of one woman together. Everything the other record holds comes over to the
// one that stays; where both hold the same thing, the one that stays wins. The record that goes is
// written down first (merged_people), so nothing is lost for good. Takes the database as an
// argument and has no server only imports, so the deploy script can use it too.
import type { Sql } from "postgres";
import { inviteState, type Double, type PersonRow } from "./people-check";

export type MergeOutcome = {
  keptId: string;
  removedId: string;
  /** How many rows (or, for a one row table, how many empty fields) came over, by table. */
  moved: Record<string, number>;
  /** Her password came over, because the record that stays had none. */
  passwordCameOver: boolean;
  /** Her level now. When the two records disagreed, the higher one is kept and `otherLevel` is the one let go. */
  level: string | null;
  otherLevel: string | null;
};

/** These stay with their own record and go when it goes: how she signs in, and what was emailed to that address. */
const STAYS_BEHIND = new Set(["login_tokens", "sessions", "member_passwords", "notification_settings", "email_log"]);

const LEVELS = ["becoming", "legacy", "concierge"];

type Ref = { table: string; column: string; single: boolean };

const isConflict = (err: unknown) => typeof err === "object" && err !== null && /^23/.test(String((err as { code?: string }).code ?? ""));

/**
 * Bring `goId` into `keepId` and remove `goId`. Both must be women or clients (never Leah or her
 * team). Runs as one step: either all of it happens or none of it does.
 */
export async function mergePeople(sql: Sql, keepId: string, goId: string, by: string | null = null): Promise<MergeOutcome> {
  if (keepId === goId) throw new Error("Those are the same record.");
  return sql.begin(async (tx) => {
    const people = await tx<{ id: string; role: string; level: string; checkout_ref: string | null }[]>`
      select id, role, level, checkout_ref from members where id in (${keepId}, ${goId}) for update`;
    const keep = people.find((p) => p.id === keepId);
    const go = people.find((p) => p.id === goId);
    if (!keep || !go) throw new Error("One of them is no longer here.");
    if (keep.role === "admin" || go.role === "admin") throw new Error("Leah and her team are never brought together this way.");

    const refs = await tx<Ref[]>`
      select cl.relname as table, att.attname as column,
        exists (
          select 1 from pg_index i
          where i.indrelid = con.conrelid and i.indisunique and i.indnatts = 1 and i.indkey[0] = con.conkey[1]
        ) as single
      from pg_constraint con
      join pg_class cl on cl.oid = con.conrelid
      join pg_namespace ns on ns.oid = cl.relnamespace
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
      where con.contype = 'f' and con.confrelid = 'public.members'::regclass and ns.nspname = 'public'
        and array_length(con.conkey, 1) = 1
      order by cl.relname, att.attname`;

    // The record that goes, as it stood, with her Blueprint and profile.
    const [{ removed }] = await tx<{ removed: Record<string, unknown> }[]>`
      select (to_jsonb(m) - 'calendar_token')
        || jsonb_build_object('blueprint', (select to_jsonb(b) from blueprints b where b.member_id = m.id))
        || jsonb_build_object('profile', (select to_jsonb(p) from profiles p where p.member_id = m.id)) as removed
      from members m where m.id = ${goId}`;

    const moved: Record<string, number> = {};
    const count = (table: string, n: number) => {
      if (n) moved[table] = (moved[table] ?? 0) + n;
    };

    // Scores Leah typed in from her list twice over would show as two sittings: keep one.
    await tx`
      delete from assessments g using assessments k
      where g.member_id = ${goId} and k.member_id = ${keepId} and g.source = 'leah'
        and g.energy = k.energy and g.emotional = k.emotional and g.decision = k.decision
        and g.leadership = k.leadership and g.relationship = k.relationship`;

    for (const ref of refs) {
      if (STAYS_BEHIND.has(ref.table)) continue;
      const t = tx(ref.table);
      const c = tx(ref.column);
      if (ref.single) {
        const [mine] = await tx`select 1 from ${t} where ${c} = ${keepId}`;
        if (!mine) {
          count(ref.table, (await tx`update ${t} set ${c} = ${keepId} where ${c} = ${goId}`).count);
          continue;
        }
        // Both have a row: whatever is empty on the one that stays is filled from the other.
        const cols = await tx<{ column_name: string }[]>`
          select column_name from information_schema.columns
          where table_schema = 'public' and table_name = ${ref.table} and column_name not in (${ref.column}, 'updated_at')`;
        for (const { column_name } of cols) {
          const f = tx(column_name);
          const filled = await tx`
            update ${t} k set ${f} = g.${f} from ${t} g
            where k.${c} = ${keepId} and g.${c} = ${goId}
              and (k.${f} is null or k.${f}::text in ('', '{}', '[]'))
              and g.${f} is not null and g.${f}::text not in ('', '{}', '[]')`;
          count(ref.table, filled.count);
        }
        continue;
      }
      // Many rows: each comes over unless the one that stays already has the same thing (the same
      // course, the same group, the same month), in which case hers wins.
      const rows = await tx<{ at: string }[]>`select ctid::text as at from ${t} where ${c} = ${goId}`;
      for (const { at } of rows) {
        try {
          const done = await tx.savepoint((sp) => sp`update ${sp(ref.table)} set ${sp(ref.column)} = ${keepId} where ctid = ${at}::tid and ${sp(ref.column)} = ${goId}`);
          count(ref.table, done.count);
        } catch (err) {
          if (!isConflict(err)) throw err;
        }
      }
    }

    // Her password comes over only if the record that stays has none, so she is never locked out.
    const [keepPass] = await tx`select 1 from member_passwords where member_id = ${keepId}`;
    let passwordCameOver = false;
    if (!keepPass) {
      passwordCameOver = (await tx`update member_passwords set member_id = ${keepId} where member_id = ${goId}`).count > 0;
    }

    // Her level: the Lounge record's. If both are in the Lounge and disagree, the higher one stays,
    // so nobody loses something she paid for; Leah can change it on her Desk.
    const inLounge = [keep, go].filter((p) => p.role === "member");
    const level = inLounge.length ? inLounge.map((p) => p.level).sort((a, b) => LEVELS.indexOf(b) - LEVELS.indexOf(a))[0] : null;
    const otherLevel = inLounge.length === 2 && keep.level !== go.level ? (level === keep.level ? go.level : keep.level) : null;

    if (go.checkout_ref) await tx`update members set checkout_ref = null where id = ${goId}`;
    await tx`
      update members k set
        role = case when g.role = 'member' then 'member' else k.role end,
        level = ${level ?? keep.level},
        payment_plan = case when k.role <> 'member' and g.role = 'member' then g.payment_plan else k.payment_plan end,
        coaching = k.coaching or g.coaching,
        status = case when k.status = 'invited' and (g.status = 'active' or ${passwordCameOver}) then 'active' else k.status end,
        honorific = case when k.honorific = '' then g.honorific else k.honorific end,
        last_name = case when k.last_name = '' then g.last_name else k.last_name end,
        photo_path = coalesce(k.photo_path, g.photo_path),
        checkout_ref = coalesce(k.checkout_ref, ${go.checkout_ref}),
        last_seen_at = greatest(k.last_seen_at, g.last_seen_at),
        tour_seen_at = coalesce(k.tour_seen_at, g.tour_seen_at),
        tour_taken_at = coalesce(k.tour_taken_at, g.tour_taken_at),
        tour_asked_at = greatest(k.tour_asked_at, g.tour_asked_at),
        tour_asks = greatest(k.tour_asks, g.tour_asks),
        created_at = least(k.created_at, g.created_at)
      from members g where k.id = ${keepId} and g.id = ${goId}`;

    await tx`insert into merged_people (kept_id, removed, moved, merged_by) values (${keepId}, ${tx.json(removed as never)}, ${tx.json(moved)}, ${by})`;
    await tx`delete from members where id = ${goId}`;
    return { keptId: keepId, removedId: goId, moved, passwordCameOver, level, otherLevel };
  }) as Promise<MergeOutcome>;
}

/** What came over, in a few plain words for Leah. */
export function cameOverWords(moved: Record<string, number>): string {
  const names: [string, string][] = [
    ["assessments", "her scores"],
    ["blueprints", "her Blueprint"],
    ["profiles", "her profile"],
    ["course_grants", "her courses"],
    ["lesson_progress", "her place in her courses"],
    ["coaching_group_members", "her groups"],
    ["room_items", "her room"],
    ["private_messages", "her private line"],
    ["notes", "her notes"],
  ];
  const said = names.filter(([table]) => moved[table]).map(([, words]) => words);
  const other = Object.keys(moved).some((table) => !names.some(([t]) => t === table));
  if (other) said.push(said.length ? "everything else she had" : "everything she had");
  if (!said.length) return "";
  return said.length === 1 ? said[0] : `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}`;
}

/**
 * Which record of a double to keep. `sure` is true only when the choice makes itself: she has come
 * in with exactly one of them, or she has come in with neither and exactly one of them was invited
 * (her link has to keep working, so that one stays and the other's scores come over to it).
 */
export function suggestKeep(people: PersonRow[]): { keepId: string; sure: boolean } {
  const cameIn = people.filter((p) => p.has_password);
  if (cameIn.length === 1) return { keepId: cameIn[0].id, sure: true };
  if (!cameIn.length) {
    const invited = people.filter((p) => inviteState(p) !== "not_invited");
    if (invited.length === 1) return { keepId: invited[0].id, sure: true };
  }
  const rank = (p: PersonRow) =>
    (p.has_password ? 16 : 0) + (p.role === "member" ? 8 : 0) + (inviteState(p) !== "not_invited" ? 4 : 0) + (p.has_scores ? 2 : 0);
  const best = [...people].sort((a, b) => rank(b) - rank(a) || a.created_at.getTime() - b.created_at.getTime())[0];
  return { keepId: best.id, sure: false };
}

export type TidyOutcome = { merged: number; left: number; refused: boolean; notes: string[] };

/**
 * Brings together every pair where the choice makes itself (see suggestKeep). Anything less clear
 * is left for Leah to decide in People and invitations. Refuses to touch anything if there are
 * more such pairs than `atMost`, so a surprise never removes a crowd. Its notes say what happened
 * without a name or an address, so they can go in the deploy log.
 */
export async function tidyDoubles(sql: Sql, rows: PersonRow[], doubles: Double[], atMost: number): Promise<TidyOutcome> {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const clear = doubles.filter((d) => d.ids.length === 2 && suggestKeep(d.ids.map((id) => byId.get(id)!)).sure);
  if (clear.length > atMost) {
    return { merged: 0, left: doubles.length, refused: true, notes: [`${clear.length} pairs could be brought together, more than the ${atMost} expected, so none were touched.`] };
  }
  const notes: string[] = [];
  let merged = 0;
  for (const d of clear) {
    const pair = d.ids.map((id) => byId.get(id)!);
    const { keepId } = suggestKeep(pair);
    const keep = byId.get(keepId)!;
    const goId = d.ids.find((id) => id !== keepId)!;
    const out = await mergePeople(sql, keepId, goId);
    merged++;
    const tables = Object.entries(out.moved).map(([t, n]) => `${t} ${n}`).join(", ");
    notes.push(
      `Brought a pair together, keeping the record that ${keep.has_password ? "has come in" : "was invited"}. Came over: ${tables || "nothing, the other record was empty"}.` +
        (out.otherLevel ? ` Their levels differed: she is at ${out.level} now (the other record said ${out.otherLevel}).` : ""),
    );
  }
  return { merged, left: doubles.length - merged, refused: false, notes };
}
