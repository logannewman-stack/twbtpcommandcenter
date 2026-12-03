// Load the program: months, Library items, launch copy and Leah's admin account.
//   npm run db:seed                     program content only (safe to rerun; never overwrites Leah's edits)
//   npm run db:seed -- --library-dir=./library-files   also upload the program PDFs found in that folder
//   npm run db:sample                   program content plus twenty sample women (local only; on the live site,
//                                       Leah's Desk can add and remove them)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import { connection } from "../src/lib/db-config";
import { parseAdminEmails } from "../src/lib/env";
import { fillSampleWomen } from "../src/lib/sample-women";
import { loadEnv } from "./lib/load-env";

loadEnv();
const { url, ssl } = connection();
const sql = postgres(url, { prepare: false, ssl, onnotice: () => {} });
const SAMPLE = process.argv.includes("--sample");
if (SAMPLE && (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV || /supabase\.(co|com)/.test(url))) {
  throw new Error("Refusing to load sample women into a production database.");
}
const libraryDirArg = process.argv.find((a) => a.startsWith("--library-dir="));

// Imported after env is loaded so storage picks up STORAGE_PROVIDER.
async function storage() {
  return import("../src/lib/storage");
}

async function program() {
  return import("../src/lib/program");
}

const LIBRARY = [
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

async function seedProgram() {
  const { PROGRAM_MONTHS, PROGRAM_YEAR } = await program();
  for (const m of PROGRAM_MONTHS) {
    const local = `${PROGRAM_YEAR}-${String(m.month).padStart(2, "0")}-${String(m.sessionDay).padStart(2, "0")} 12:00`;
    await sql`
      insert into months (month, theme, theme_title, one_line, session_at, blueprint_pages, book, book_author, bonus_book, leah_note)
      values (${m.month}, ${m.theme}, ${m.themeTitle}, ${m.oneLine}, (${local}::timestamp at time zone 'America/Chicago'),
              ${sql.json(m.blueprintPages)}, ${m.book}, ${m.bookAuthor}, ${m.bonusBook}, ${m.month === 1 ? JANUARY_NOTE : null})
      on conflict (month) do nothing`;
  }
  console.log("Months: 12 sessions, themes and books.");

  for (const item of LIBRARY) {
    const levels = item.levels === "all" ? ["becoming", "legacy", "concierge"] : ["legacy", "concierge"];
    await sql`
      insert into library_items (slug, title, description, group_key, levels, link_url, cover_tone, featured_months, sort, added_at)
      values (${item.slug}, ${item.title}, ${item.description}, ${item.group}, ${levels}, ${"link" in item ? item.link : null},
              ${item.tone}, ${item.months as unknown as number[]}, ${item.sort}, '2026-12-01')
      on conflict (slug) do nothing`;
  }
  console.log(`Library: ${LIBRARY.length} items.`);

  await sql`insert into settings (key, value) values ('welcome_note', ${sql.json(WELCOME_NOTE)}) on conflict (key) do nothing`;
  await sql`insert into settings (key, value) values ('default_join_link', ${sql.json("")}) on conflict (key) do nothing`;
  for (const q of QUESTIONS) {
    await sql`insert into weekly_questions (week_of, body) values (${q.week}, ${q.body}) on conflict (week_of) do nothing`;
  }
  console.log("Launch copy: welcome note, January note and the first three questions of the week.");

  // Leah, and anyone else listed in ADMIN_EMAIL, sees everything. Names are only set the first time,
  // so a name changed in Get to Know Me stays changed.
  const admins = parseAdminEmails(process.env.ADMIN_EMAIL || (SAMPLE ? "leah@example.com" : ""));
  for (const a of admins) {
    const rows = await sql`
      insert into members (first_name, last_name, email, role, level, status)
      values (${a.firstName}, ${a.lastName}, ${a.email}, 'admin', 'concierge', 'active')
      on conflict (lower(email)) do update set role = 'admin', status = 'active'
      returning id`;
    await sql`insert into notification_settings (member_id) values (${rows[0].id}) on conflict do nothing`;
  }
  console.log(admins.length ? `Admin accounts: ${admins.map((a) => `${a.firstName} ${a.lastName}`.trim()).join(", ")}` : "Set ADMIN_EMAIL to create Leah's admin account.");
}

async function uploadLibrary(dir: string) {
  const { putFile } = await storage();
  const files = await readdir(dir);
  for (const item of LIBRARY) {
    if (!("file" in item)) continue;
    const name = files.find((f) => f.toLowerCase() === item.file.toLowerCase());
    if (!name) {
      console.log(`  not found: ${item.file}`);
      continue;
    }
    const key = await putFile(`library/${item.slug}.pdf`, await readFile(path.join(dir, name)), "application/pdf");
    await sql`update library_items set file_path = ${key} where slug = ${item.slug}`;
    console.log(`  uploaded: ${item.title}`);
  }
}

async function main() {
  await seedProgram();
  const { ensureBucket } = await storage();
  console.log(await ensureBucket());
  if (libraryDirArg) await uploadLibrary(libraryDirArg.split("=")[1]);
  if (SAMPLE) {
    console.log(await fillSampleWomen(sql, { files: true }));
    console.log("Sign in as jenna.morales@example.com or leah@example.com.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
