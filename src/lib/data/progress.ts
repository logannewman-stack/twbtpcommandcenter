// How each woman's year is going: the signals Leah sees for everyone, and each woman sees for herself.
//
// Privacy, the same rules as everywhere else:
//  - A note she keeps to herself is hers alone. Leah sees only notes shared with her.
//  - Posts without her name count toward her year only where Leah may see anonymous names
//    (LEAH_SEES_ANONYMOUS_NAMES), and so do her replies inside her own anonymous threads.
//  - Her own view shows everything that is hers.
import { sql } from "@/lib/db";
import { LEAH_SEES_ANONYMOUS_NAMES } from "@/lib/community";
import { CAPACITY_KEYS, ONE_THINGS, type CapacityKey } from "@/lib/program";
import { programMonth } from "@/lib/time";
import type { Member } from "@/lib/types";

/** Who is looking: Leah (or her team) sees her; she sees herself. */
/** Whose eyes: hers ("self"), Leah's, or Leah's team's (no notes, no private line, no posts without her name). */
export type Lens = "leah" | "self" | "team";

export type FirstSteps = { calendar: Date | null; profile: boolean; library: Date | null };

export type WomanSummary = Pick<
  Member,
  "id" | "honorific" | "first_name" | "last_name" | "level" | "status" | "photo_path" | "time_zone" | "joined_at" | "last_seen_at"
> & {
  steps: FirstSteps;
  assessedAt: Date | null;
  blueprintReady: boolean;
  /** Month (1 to 12) to her one thing for that month. */
  oneThings: Record<number, string>;
  /** Months she said Count me in for Book Club. */
  bookMonths: number[];
  bookActions: number;
  posts: number;
  replies: number;
  wall: number;
  notesShared: number;
};

type SummaryRow = Omit<WomanSummary, "steps" | "assessedAt" | "blueprintReady" | "oneThings" | "bookMonths" | "bookActions" | "notesShared"> & {
  calendar_fetched_at: Date | null;
  library_seen_at: Date | null;
  profile_started: boolean;
  assessed_at: Date | null;
  blueprint_ready: boolean;
  one_things: Record<string, string> | null;
  book_months: number[] | null;
  book_actions: number;
  notes_shared: number;
};

/** True once she has written anything in Get to Know Me. The same test the Welcome page uses. */
const profileStarted = () => sql`(
  p.member_id is not null and (
    coalesce(p.city, p.practice, p.candy, p.coffee_order, p.favorite_color, p.favorite_movie, p.song, p.perfect_saturday, p.vacation_spot,
             p.surprising_fact, p.why_dentistry, p.hope_this_year, p.ask_me_about, p.love_language, p.recharge, p.enneagram) is not null
    or p.birthday_month is not null or p.kids_count is not null or p.years_in_dentistry is not null))`;

function summaries(where: ReturnType<typeof profileStarted>, lens: Lens) {
  const seesAnon = lens === "self" || (lens === "leah" && LEAH_SEES_ANONYMOUS_NAMES);
  const seesNotes = lens !== "team";
  return sql<SummaryRow[]>`
    select m.id, m.honorific, m.first_name, m.last_name, m.level, m.status, m.photo_path, m.time_zone, m.joined_at, m.last_seen_at,
      m.calendar_fetched_at, m.library_seen_at,
      ${profileStarted()} as profile_started,
      (select max(a.taken_at) from assessments a where a.member_id = m.id) as assessed_at,
      (b.pdf_path is not null) as blueprint_ready,
      (select json_object_agg(o.month, o.choice) from one_things o where o.member_id = m.id) as one_things,
      (select json_agg(bc.month order by bc.month) from book_club bc where bc.member_id = m.id and bc.opted_in) as book_months,
      (select count(*)::int from book_club bc where bc.member_id = m.id and length(trim(coalesce(bc.one_action, ''))) > 0) as book_actions,
      (select count(*)::int from posts x where x.member_id = m.id and not x.hidden and (${seesAnon} or not x.anonymous)) as posts,
      (select count(*)::int from replies r where r.member_id = m.id and not r.hidden
         and (${seesAnon} or not exists (select 1 from posts pp where pp.id = r.post_id and pp.anonymous and pp.member_id = r.member_id))) as replies,
      (select count(*)::int from wall_items w where w.member_id = m.id and not w.hidden) as wall,
      (select count(*)::int from notes n where ${seesNotes} and n.member_id = m.id and n.shared_with_leah and length(trim(n.body)) > 0) as notes_shared
    from members m
    left join blueprints b on b.member_id = m.id
    left join profiles p on p.member_id = m.id
    where m.role = 'member' and ${where}
    order by m.first_name, m.last_name`;
}

function shape(r: SummaryRow): WomanSummary {
  const oneThings: Record<number, string> = {};
  for (const [k, v] of Object.entries(r.one_things ?? {})) oneThings[Number(k)] = v;
  return {
    id: r.id,
    honorific: r.honorific,
    first_name: r.first_name,
    last_name: r.last_name,
    level: r.level,
    status: r.status,
    photo_path: r.photo_path,
    time_zone: r.time_zone,
    joined_at: r.joined_at,
    last_seen_at: r.last_seen_at,
    steps: { calendar: r.calendar_fetched_at, profile: r.profile_started, library: r.library_seen_at },
    assessedAt: r.assessed_at,
    blueprintReady: r.blueprint_ready,
    oneThings,
    bookMonths: r.book_months ?? [],
    bookActions: r.book_actions,
    posts: r.posts,
    replies: r.replies,
    wall: r.wall,
    notesShared: r.notes_shared,
  };
}

/** Every woman in the program (not the team), for Leah's view of everyone. */
export async function everyonesYear(lens: Lens = "leah"): Promise<WomanSummary[]> {
  return (await summaries(sql`true`, lens)).map(shape);
}

export function settledIn(s: FirstSteps): number {
  return [s.calendar !== null, s.profile, s.library !== null].filter(Boolean).length;
}

export function oneThingTitle(key: string | undefined): string | null {
  return ONE_THINGS.find((o) => o.key === key)?.title ?? null;
}

// One woman's whole year ------------------------------------------------------------------------

export type Scores = Record<CapacityKey, number>;

export type YearMonth = {
  month: number;
  oneThing: string | null;
  book: { optedIn: boolean; action: string | null; toldSomeone: boolean } | null;
  notes: { body: string; shared: boolean; updatedAt: Date }[];
  posts: number;
  replies: number;
  wall: number;
};

export type YearPost = { id: string; room: string; body: string; anonymous: boolean; createdAt: Date; replies: number };
export type YearWall = { id: string; kind: string; body: string | null; word: string | null; capacity: string | null; photoPath: string | null; createdAt: Date };

export type WomanYear = {
  summary: WomanSummary;
  lens: Lens;
  firstScores: (Scores & { takenAt: Date }) | null;
  latestScores: (Scores & { takenAt: Date }) | null;
  assessments: number;
  blueprint: { statement: string | null; trueNorth: string | null; trueNorthLine: string | null; word: string | null; uploadedAt: Date | null } | null;
  months: YearMonth[];
  recentPosts: YearPost[];
  recentWall: YearWall[];
  privateLine: { messages: number; lastAt: Date | null } | null;
  buddies: string[];
};

type ScoreRow = Scores & { taken_at: Date };

/**
 * Her year, month by month. With lens "leah", notes she kept to herself are left out entirely,
 * and posts without her name only appear where Leah may see anonymous names.
 */
export async function womanYear(id: string, lens: Lens, season: number): Promise<WomanYear | null> {
  const [row] = await summaries(sql`m.id = ${id}`, lens);
  if (!row) return null;
  const summary = shape(row);
  const tz = summary.time_zone;
  const seesAnon = lens === "self" || (lens === "leah" && LEAH_SEES_ANONYMOUS_NAMES);

  const scores = await sql<ScoreRow[]>`
    select taken_at, energy, emotional, decision, leadership, relationship from assessments where member_id = ${id} order by taken_at`;
  const pick = (s: ScoreRow | undefined) =>
    s ? { ...(Object.fromEntries(CAPACITY_KEYS.map((k) => [k, s[k]])) as Scores), takenAt: s.taken_at } : null;

  const [bp] = await sql<{ statement: string | null; true_north: string | null; true_north_line: string | null; word: string | null; uploaded_at: Date | null }[]>`
    select statement, true_north, true_north_line, word, uploaded_at from blueprints where member_id = ${id}`;

  const book = await sql<{ month: number; opted_in: boolean; one_action: string | null; told_someone: boolean }[]>`
    select month, opted_in, one_action, told_someone from book_club where member_id = ${id}`;
  const notes = await sql<{ month: number; body: string; shared_with_leah: boolean; updated_at: Date }[]>`
    select month, body, shared_with_leah, updated_at from notes
    where member_id = ${id} and length(trim(body)) > 0 and (${lens === "self"} or (${lens === "leah"} and shared_with_leah))
    order by updated_at`;

  const posts = await sql<{ id: string; room: string; body: string; anonymous: boolean; created_at: Date; replies: number }[]>`
    select p.id, p.room, p.body, p.anonymous, p.created_at,
      (select count(*)::int from replies r where r.post_id = p.id and not r.hidden) as replies
    from posts p where p.member_id = ${id} and not p.hidden and (${seesAnon} or not p.anonymous)
    order by p.created_at desc`;
  const replies = await sql<{ created_at: Date }[]>`
    select r.created_at from replies r join posts p on p.id = r.post_id
    where r.member_id = ${id} and not r.hidden and not p.hidden
      and (${seesAnon} or not (p.anonymous and p.member_id = r.member_id))`;
  const wall = await sql<{ id: string; kind: string; body: string | null; word: string | null; capacity: string | null; photo_path: string | null; created_at: Date }[]>`
    select id, kind, body, word, capacity, photo_path, created_at from wall_items where member_id = ${id} and not hidden order by created_at desc`;

  const months: YearMonth[] = Array.from({ length: 12 }, (_, i) => {
    const month = i + 1;
    const b = book.find((x) => x.month === month);
    const inMonth = (d: Date) => programMonth(d, tz) === month;
    return {
      month,
      oneThing: summary.oneThings[month] ?? null,
      book: b ? { optedIn: b.opted_in, action: b.one_action?.trim() || null, toldSomeone: b.told_someone } : null,
      notes: notes.filter((n) => n.month === month).map((n) => ({ body: n.body, shared: n.shared_with_leah, updatedAt: n.updated_at })),
      posts: posts.filter((p) => inMonth(p.created_at)).length,
      replies: replies.filter((r) => inMonth(r.created_at)).length,
      wall: wall.filter((w) => inMonth(w.created_at)).length,
    };
  });

  let privateLine: WomanYear["privateLine"] = null;
  if (summary.level === "concierge" && lens !== "team") {
    const [pl] = await sql<{ n: number; last: Date | null }[]>`
      select count(*)::int as n, max(created_at) as last from private_messages where member_id = ${id}`;
    privateLine = { messages: pl.n, lastAt: pl.last };
  }

  const buddies = await sql<{ first_name: string }[]>`
    select m.first_name from buddies b join members m on m.id = b.member_id
    where b.season = ${season} and b.member_id <> ${id}
      and b.group_no = (select group_no from buddies where season = ${season} and member_id = ${id})
    order by m.first_name`;

  return {
    summary,
    lens,
    firstScores: pick(scores[0]),
    latestScores: pick(scores[scores.length - 1]),
    assessments: scores.length,
    blueprint: bp ? { statement: bp.statement, trueNorth: bp.true_north, trueNorthLine: bp.true_north_line, word: bp.word, uploadedAt: bp.uploaded_at } : null,
    months,
    recentPosts: posts.slice(0, 5).map((p) => ({ id: p.id, room: p.room, body: p.body, anonymous: p.anonymous, createdAt: p.created_at, replies: p.replies })),
    recentWall: wall.slice(0, 6).map((w) => ({
      id: w.id,
      kind: w.kind,
      body: w.body,
      word: w.word,
      capacity: w.capacity,
      photoPath: w.photo_path,
      createdAt: w.created_at,
    })),
    privateLine,
    buddies: buddies.map((b) => b.first_name),
  };
}
