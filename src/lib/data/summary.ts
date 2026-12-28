import "server-only";
import { sql } from "../db";
import type { FridaySummaryData } from "../email/templates";
import { canSee, type LibraryItem } from "../library";
import { MONTH_NAMES } from "../program";
import { formatDayLong, formatTimeRange, programMonth, weekOf, zonedParts } from "../time";
import { getMonth, nextSession, questionForWeek } from "./program-data";
import { weekRow } from "./weekly";

type Recipient = { id: string; first_name: string; level: string; role: string; time_zone: string };

/** The Friday (YYYY-MM-DD, her time) of the week containing `at`, counting Friday to Thursday. */
export function fridayOf(at: Date, tz: string): string {
  const p = zonedParts(at, tz);
  const back = (p.weekday + 2) % 7; // days since Friday
  return new Date(Date.UTC(p.year, p.month - 1, p.day - back)).toISOString().slice(0, 10);
}

function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n).replace(/\s+\S*$/, "")}…` : one;
}

/**
 * Everything in one woman's Friday summary. Privacy: nothing from Hold in My Heart, no anonymous
 * posts (their words stay at the Table), only first names, and never her own birthday back to her.
 */
export async function buildFridaySummary(member: Recipient, at: Date): Promise<FridaySummaryData> {
  const tz = member.time_zone;
  const month = programMonth(at, tz);
  const m = (await getMonth(month))!;
  const weekAgo = new Date(at.getTime() - 7 * 86_400_000);
  const next = await nextSession(at);

  const library = await sql<LibraryItem[]>`select * from library_items where added_at > ${weekAgo} order by added_at desc`;
  const posts = await sql<{ first_name: string; room: string; body: string; replies: number }[]>`
    select m.first_name, p.room, p.body,
           (select count(*)::int from replies r where r.post_id = p.id and not r.hidden) as replies
    from posts p join members m on m.id = p.member_id
    where p.created_at > ${weekAgo} and not p.hidden and not p.anonymous and p.room <> 'heart'
    order by p.pinned desc, replies desc, p.created_at desc limit 3`;
  // Hold in My Heart stays inside the Lounge: the email only says there is something new.
  const [{ heart }] = await sql<{ heart: number }[]>`
    select count(*)::int as heart from posts where room = 'heart' and not hidden and created_at > ${weekAgo}`;
  const wall = await sql<{ first_name: string; kind: string; body: string | null }[]>`
    select m.first_name, w.kind, w.body from wall_items w join members m on m.id = w.member_id
    where w.created_at > ${weekAgo} and not w.hidden order by w.created_at desc limit 20`;

  // Birthdays from this Friday through next Thursday, in her time zone.
  const friday = fridayOf(at, tz);
  const days: { month: number; day: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(`${friday}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    days.push({ month: d.getUTCMonth() + 1, day: d.getUTCDate() });
  }
  const birthdays = await sql<{ first_name: string; birthday_month: number; birthday_day: number }[]>`
    select m.first_name, p.birthday_month, p.birthday_day from profiles p join members m on m.id = p.member_id
    where m.status in ('active', 'invited') and m.role = 'member' and m.id <> ${member.id}
      and (p.birthday_month * 100 + p.birthday_day) = any(${days.map((d) => d.month * 100 + d.day)}::int[])`;
  const order = (b: { birthday_month: number; birthday_day: number }) => days.findIndex((d) => d.month === b.birthday_month && d.day === b.birthday_day);
  birthdays.sort((a, b) => order(a) - order(b));

  const [note] = await sql<{ body: string }[]>`select body from summary_notes where week_of = ${friday}`;
  // This Week from Leah: her line for the week closes the email.
  const week = await weekRow(weekOf(at, tz));

  const visions = wall.filter((w) => w.kind === "vision");
  const gratitudes = wall.filter((w) => w.kind === "gratitude").length;
  const progress = wall.filter((w) => w.kind === "progress").slice(0, 2);
  const wallHighlights = [
    ...(visions.length ? [`${listFirst(visions.map((v) => v.first_name))} shared ${visions.length === 1 ? "her vision board" : "vision boards"}`] : []),
    ...progress.map((p) => `${p.first_name}: ${clip(p.body ?? "", 90)}`),
    ...(gratitudes ? [`${gratitudes === 1 ? "One gratitude" : `${gratitudes} gratitudes`} added`] : []),
  ];

  return {
    firstName: member.first_name,
    monthName: MONTH_NAMES[month - 1],
    theme: m.theme,
    themeTitle: m.theme_title,
    next: next ? { dayText: formatDayLong(next.session_at, tz), timeText: formatTimeRange(next.session_at, next.session_minutes, tz), themeTitle: next.theme_title } : null,
    newInLibrary: library.filter((i) => canSee(i, { level: member.level, role: "member" })).map((i) => i.title),
    tableHighlights: [
      ...posts.map((p) => `${p.first_name} ${p.room === "ask" ? "asked" : "shared"}: "${clip(p.body, 90)}"${p.replies ? ` (${p.replies === 1 ? "1 reply" : `${p.replies} replies`})` : ""}`),
      ...(heart ? [heart === 1 ? "New post in Hold in My Heart" : "New posts in Hold in My Heart"] : []),
    ],
    wallHighlights,
    birthdays: birthdays.map((b) => `${b.first_name} on ${MONTH_NAMES[b.birthday_month - 1]} ${b.birthday_day}`),
    leahNote: note?.body ?? null,
    question: await questionForWeek(weekOf(at, tz)),
    weekLine: week?.line?.trim() ? { title: week.title, line: week.line.trim() } : null,
  };
}

function listFirst(names: string[]) {
  const u = [...new Set(names)];
  if (u.length <= 2) return u.join(" and ");
  return `${u.slice(0, 2).join(", ")} and ${u.length - 2 === 1 ? "one more" : `${u.length - 2} more`}`;
}

/** Is it Friday at 6 a.m. or later in her time zone? (The hourly job sends once per Friday.) */
export function isSummaryTime(at: Date, tz: string): boolean {
  const p = zonedParts(at, tz);
  return p.weekday === 5 && p.hour >= 6;
}
