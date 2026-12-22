// The year's program as it first goes in: the twelve months, the Library, Leah's launch copy and
// the admin accounts. Shared by `npm run db:seed` and the built-in preview database.
import type { Sql } from "postgres";
import type { TeamAdmin } from "../env";
import { PROGRAM_MONTHS, PROGRAM_YEAR } from "../program";

export const LIBRARY = [
  { slug: "book-club", title: "The Becoming Book Club", description: "One book a month, with a companion guide.", group: "for_you", levels: "all", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], tone: "navy", sort: 10, file: "The Becoming Book Club.pdf" },
  { slug: "joy-list", title: "The Joy List Challenge", description: "Thirty days of joy on purpose.", group: "for_you", levels: "all", months: [2, 6], tone: "blush", sort: 20, file: "The Joy List Challenge.pdf" },
  { slug: "vision-studio", title: "The Becoming Vision Studio", description: "A vision board night, alone or with friends.", group: "for_you", levels: "all", months: [1], tone: "gold", sort: 30, file: "The Becoming Vision Studio.pdf" },
  { slug: "strong-in-15", title: "Strong in 15", description: "Fifteen minutes for your wrists, neck and back.", group: "for_you", levels: "all", months: [2], tone: "cream", sort: 40, file: "Strong in 15.pdf" },
  { slug: "vitality-beauty", title: "The Vitality and Beauty Edit", description: "The rituals that keep me filled up.", group: "for_you", levels: "all", months: [2], tone: "blush", sort: 50, file: "The Vitality and Beauty Edit.pdf" },
  { slug: "reflections-embarking", title: "Reflections and Embarking", description: "Close one year and step into the next on purpose.", group: "for_you", levels: "all", months: [12, 1], tone: "cream", sort: 60, file: "Reflections and Embarking.pdf" },
  { slug: "reconnection-kit", title: "Relationship Reconnection Kit", description: "Conversation cards to pull out over dinner.", group: "relationships", levels: "all", months: [6, 9], tone: "blush", sort: 70, file: "Relationship Reconnection Kit.pdf" },
  { slug: "through-change", title: "Becoming Through Change", description: "For the seasons when life shifts under you.", group: "relationships", levels: "all", months: [], tone: "cream", sort: 80, file: "Becoming Through Change.pdf" },
  { slug: "huddle-playbook", title: "52 Week Leadership Huddle Playbook", description: "140 ideas for your Monday huddle.", group: "practice", levels: "practice", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], tone: "navy", sort: 90, file: "52 Week Leadership Huddle Playbook.pdf" },
  { slug: "leadership-code", title: "The Leadership Code", description: "Ten commitments for how you lead here.", group: "practice", levels: "practice", months: [8], tone: "gold", sort: 100, file: "The Leadership Code.pdf" },
  { slug: "culture-os", title: "Culture Operating System", description: "The system behind a team that runs well.", group: "practice", levels: "practice", months: [8], tone: "cream", sort: 110, link: "https://innerboardos.com/culture-operating-system-672001" },
] as const;

const WELCOME_NOTE = `Welcome to The Owners' Lounge.

This is your space for 2027. Your Becoming Blueprint, every guide and tool, your calendar, and the women walking this year with you are all right here.

Nothing here is due. Come in when you have five minutes or a whole evening. Take what you need and leave the rest.

This group was prayed over before I knew your names. I'm so glad you're here.`;

const JANUARY_NOTE = `January is about identity: who you are becoming, not only what you do. Before you set one more goal, get curious about the woman behind the practice and what she wants this year. Start with your Becoming Compass, and give yourself permission to want more than you've let yourself want before.`;

const QUESTIONS = [
  { week: "2027-01-11", body: "What's one thing you'd love us to know about you that has nothing to do with dentistry?" },
  { week: "2027-01-18", body: "What made you say yes to this year?" },
  { week: "2027-01-25", body: "What's one small thing that gave you energy this week?" },
];

/** The months, Library, launch copy and the admin accounts. Safe to rerun; never overwrites Leah's edits. */
export async function seedProgram(sql: Sql, admins: TeamAdmin[], log: (line: string) => void = console.log, team: TeamAdmin[] = []): Promise<void> {
  for (const m of PROGRAM_MONTHS) {
    const local = `${PROGRAM_YEAR}-${String(m.month).padStart(2, "0")}-${String(m.sessionDay).padStart(2, "0")} 12:00`;
    await sql`
      insert into months (month, theme, theme_title, one_line, session_at, blueprint_pages, book, book_author, bonus_book, leah_note)
      values (${m.month}, ${m.theme}, ${m.themeTitle}, ${m.oneLine}, (${local}::timestamp at time zone 'America/Chicago'),
              ${sql.json(m.blueprintPages)}, ${m.book}, ${m.bookAuthor}, ${m.bonusBook}, ${m.month === 1 ? JANUARY_NOTE : null})
      on conflict (month) do nothing`;
  }
  log("Months: 12 sessions, themes and books.");

  for (const item of LIBRARY) {
    const levels = item.levels === "all" ? ["becoming", "legacy", "concierge"] : ["legacy", "concierge"];
    await sql`
      insert into library_items (slug, title, description, group_key, levels, link_url, cover_tone, featured_months, sort, added_at)
      values (${item.slug}, ${item.title}, ${item.description}, ${item.group}, ${levels}, ${"link" in item ? item.link : null},
              ${item.tone}, ${item.months as unknown as number[]}, ${item.sort}, '2026-12-01')
      on conflict (slug) do nothing`;
  }
  log(`Library: ${LIBRARY.length} items.`);

  await sql`insert into settings (key, value) values ('welcome_note', ${sql.json(WELCOME_NOTE)}) on conflict (key) do nothing`;
  await sql`insert into settings (key, value) values ('default_join_link', ${sql.json("")}) on conflict (key) do nothing`;
  for (const q of QUESTIONS) {
    await sql`insert into weekly_questions (week_of, body) values (${q.week}, ${q.body}) on conflict (week_of) do nothing`;
  }
  log("Launch copy: welcome note, January note and the first three questions of the week.");

  // Leah, and anyone else listed in ADMIN_EMAIL, sees everything. Names are only set the first time,
  // so a name changed in Get to Know Me stays changed.
  // TEAM_EMAIL: Leah's team, who see her Desk but not what the women address to Leah herself.
  const teamEmails = new Set(team.map((t) => t.email));
  const everyone = [...admins.filter((a) => !teamEmails.has(a.email)).map((a) => ({ ...a, team: false })), ...team.map((t) => ({ ...t, team: true }))];
  for (const a of everyone) {
    const rows = await sql`
      insert into members (first_name, last_name, email, role, level, status, team)
      values (${a.firstName}, ${a.lastName}, ${a.email}, 'admin', 'concierge', 'active', ${a.team})
      on conflict (lower(email)) do update set role = 'admin', status = 'active', team = ${a.team}
      returning id`;
    await sql`insert into notification_settings (member_id) values (${rows[0].id}) on conflict do nothing`;
  }
  // Example accounts (preview Leah and Sam, test admins) have already taken the tour, so its offer
  // never covers the preview or a test. A real address is left alone: she is asked at her first sign in.
  await sql`update members set tour_seen_at = coalesce(tour_seen_at, now()), tour_taken_at = coalesce(tour_taken_at, now())
            where lower(email) like '%@example.com' or lower(email) like '%@example.org'`;
  const named = (list: typeof everyone) => list.map((a) => `${a.firstName} ${a.lastName}`.trim()).join(", ");
  log(admins.length ? `Admin accounts: ${named(everyone.filter((a) => !a.team))}` : "Set ADMIN_EMAIL to create Leah's admin account.");
  if (team.length) log(`Leah's team: ${named(everyone.filter((a) => a.team))}`);
}
