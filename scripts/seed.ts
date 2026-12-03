// Load the program: months, Library items, launch copy and Leah's admin account.
//   npm run db:seed                     program content only (safe to rerun; never overwrites Leah's edits)
//   npm run db:seed -- --library-dir=./library-files   also upload the program PDFs found in that folder
//   npm run db:sample                   program content plus twenty sample women (local preview only)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import sharp from "sharp";
import { sslFor } from "../src/lib/db-ssl";
import { loadEnv } from "./lib/load-env";
import { samplePdf } from "./lib/pdf";

loadEnv();
const url = process.env.DATABASE_URL ?? "postgres://lounge:lounge@localhost:5432/owners_lounge";
const sql = postgres(url, { prepare: false, ssl: sslFor(url), onnotice: () => {} });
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

  const adminEmail = (process.env.ADMIN_EMAIL ?? (SAMPLE ? "leah@example.com" : "")).trim().toLowerCase();
  if (adminEmail) {
    const rows = await sql`
      insert into members (first_name, last_name, email, role, level, status)
      values ('Leah', 'Roling', ${adminEmail}, 'admin', 'concierge', 'active')
      on conflict (lower(email)) do update set role = 'admin'
      returning id`;
    await sql`insert into notification_settings (member_id) values (${rows[0].id}) on conflict do nothing`;
    console.log(`Admin account: ${adminEmail}`);
  } else {
    console.log("Set ADMIN_EMAIL to create Leah's admin account.");
  }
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

// --- Sample data for local previews ---------------------------------------------------------------

type Sample = {
  first: string; last: string; level: "becoming" | "legacy" | "concierge"; city?: string; state?: string;
  candy?: string; enn?: string; ask?: string; bday?: [number, number]; years?: number; kids?: number; color?: string;
  why?: string[]; hardest?: string; scores?: [number, number, number, number, number]; seenDaysAgo?: number; word?: string;
};

const WOMEN: Sample[] = [
  { first: "Jenna", last: "Morales", level: "legacy", city: "Des Moines", state: "IA", candy: "Snickers", enn: "3", ask: "team meetings", bday: [5, 2], years: 14, kids: 2, color: "Navy", why: ["I loved science"], hardest: "Being the boss and the mom and still feeling like I'm behind at both.", scores: [12, 14, 11, 9, 17], word: "Steady" },
  { first: "Priya", last: "Shah", level: "concierge", city: "Austin", state: "TX", candy: "Reese's", enn: "2", ask: "hygiene schedules", bday: [7, 14], years: 11, kids: 1, color: "Blush", why: ["A dentist I admired"], hardest: "Having hard conversations with a team I care about.", scores: [15, 13, 16, 14, 18], word: "Peace" },
  { first: "Maria", last: "Santos", level: "becoming", city: "Orlando", state: "FL", candy: "Snickers", enn: "not_sure", ask: "patient experience", bday: [3, 30], years: 9, kids: 3, color: "Sage", why: ["Helping scared patients"], hardest: "Not having someone at the practice to talk to about the hard stuff.", scores: [10, 12, 14, 13, 15], word: "Present" },
  { first: "Tasha", last: "Williams", level: "legacy", city: "Chicago", state: "IL", candy: "Snickers", enn: "8", ask: "hiring an associate", bday: [2, 9], years: 18, kids: 2, color: "Gold", why: ["Wanted to own a business"], scores: [16, 11, 18, 12, 14], word: "Free" },
  { first: "Rachel", last: "Kim", level: "becoming", city: "Denver", state: "CO", candy: "Reese's", enn: "1", ask: "going out of network", bday: [11, 3], years: 12, kids: 0, color: "Teal", why: ["I loved science", "Family in dentistry"], scores: [13, 15, 12, 16, 11], word: "Brave" },
  { first: "Dana", last: "Lewis", level: "legacy", city: "Omaha", state: "NE", candy: "Reese's", enn: "7", ask: "opening a second location", bday: [2, 21], years: 21, kids: 4, color: "Navy", why: ["Wanted to own a business"], scores: [18, 16, 19, 17, 15] },
  { first: "Erin", last: "Cole", level: "becoming", city: "Nashville", state: "TN", candy: "Dark chocolate", enn: "9", ask: "work and family", bday: [8, 17], years: 7, kids: 2, color: "Blush", why: ["Family in dentistry"], scores: [9, 10, 12, 11, 13] },
  { first: "Kristen", last: "Brooks", level: "concierge", city: "Seattle", state: "WA", candy: "Twix", enn: "6", ask: "marketing", bday: [10, 5], years: 15, kids: 1, color: "Sage", why: ["A dentist I admired"], scores: [14, 14, 15, 13, 16], word: "Joy" },
  { first: "Monica", last: "Reyes", level: "becoming", city: "Ames", state: "IA", candy: "Kit Kat", enn: "4", bday: [6, 12], years: 6, kids: 3, color: "Purple", why: ["I loved science"], scores: [11, 9, 13, 10, 12], seenDaysAgo: 18 },
  { first: "Whitney", last: "Hale", level: "legacy", seenDaysAgo: 21 },
  { first: "Carly", last: "Nguyen", level: "becoming", city: "Springfield", state: "IL", candy: "Twix", enn: "2", bday: [12, 1], years: 8, kids: 1, color: "Gold", scores: [12, 13, 10, 14, 16], seenDaysAgo: 16 },
  { first: "Sofia", last: "Marino", level: "concierge", city: "Tampa", state: "FL", candy: "Dark chocolate", enn: "3", ask: "insurance", bday: [4, 22], years: 16, kids: 2, color: "Navy", why: ["The people"], hardest: "Carrying every decision home with me at night.", scores: [13, 12, 15, 18, 14] },
  { first: "Lauren", last: "Bishop", level: "becoming", city: "Cedar Rapids", state: "IA", candy: "Snickers", enn: "9", bday: [9, 8], years: 5, kids: 2, color: "Teal", why: ["A dentist I admired"], scores: [14, 16, 13, 12, 17] },
  { first: "Hannah", last: "Price", level: "legacy", city: "Houston", state: "TX", candy: "Snickers", enn: "5", ask: "systems and checklists", bday: [1, 27], years: 10, kids: 3, color: "Purple", why: ["I loved science"], scores: [16, 14, 17, 15, 13] },
  { first: "Natalie", last: "Ford", level: "becoming", city: "Atlanta", state: "GA", candy: "Reese's", enn: "2", bday: [5, 19], years: 13, kids: 2, color: "Blush", scores: [12, 11, 12, 13, 14] },
  { first: "Grace", last: "Turner", level: "becoming", city: "Minneapolis", state: "MN", candy: "Kit Kat", bday: [7, 4], years: 4, kids: 0, scores: [15, 15, 14, 14, 15] },
  { first: "Olivia", last: "Grant", level: "legacy", city: "Columbus", state: "OH", candy: "Snickers", enn: "1", ask: "budgets and overhead", years: 19, kids: 2, color: "Coral", scores: [17, 13, 16, 19, 15] },
  { first: "Megan", last: "Holt", level: "becoming", city: "Phoenix", state: "AZ", candy: "Dark chocolate", enn: "6", bday: [3, 3], years: 9, kids: 1, scores: [10, 13, 11, 12, 14] },
  { first: "Allison", last: "Park", level: "becoming", city: "Buffalo", state: "NY", candy: "Reese's", enn: "3", years: 12, kids: 2, color: "Sage" },
  { first: "Beth", last: "Rowan", level: "becoming" },
];

const ZONES: Record<string, string> = { FL: "America/New_York", GA: "America/New_York", OH: "America/New_York", NY: "America/New_York", TN: "America/Chicago", CO: "America/Denver", AZ: "America/Phoenix", WA: "America/Los_Angeles" };

async function photo(color: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100"><rect width="100%" height="100%" fill="${color}"/>
    <rect x="60" y="60" width="780" height="980" fill="none" stroke="#FBF8F2" stroke-width="4"/>
    <text x="450" y="560" font-family="Georgia" font-size="64" fill="#FBF8F2" text-anchor="middle">${label}</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}

/** Sample activity is dated relative to LOUNGE_TODAY, so a preview of another month looks lived in. */
function clock(): number {
  const o = process.env.LOUNGE_TODAY;
  if (o && /^\d{4}-\d{2}-\d{2}$/.test(o) && process.env.NODE_ENV !== "production") return new Date(`${o}T${new Date().toISOString().slice(11)}`).getTime();
  return Date.now();
}

async function seedSample() {
  if (process.env.NODE_ENV === "production") throw new Error("Sample women are for local previews only.");
  const { putFile } = await storage();
  const { PROGRAM_MONTHS } = await program();
  const ids: Record<string, string> = {};

  for (const w of WOMEN) {
    const email = `${w.first.toLowerCase()}.${w.last.toLowerCase()}@example.com`;
    const seen = w.seenDaysAgo !== undefined ? new Date(clock() - w.seenDaysAgo * 86_400_000) : w.first === "Beth" ? null : new Date(clock() - 2 * 86_400_000);
    const [row] = await sql<{ id: string }[]>`
      insert into members (honorific, first_name, last_name, email, level, status, time_zone, last_seen_at, guide_dismissed, invited_at)
      values ('Dr.', ${w.first}, ${w.last}, ${email}, ${w.level}, ${seen ? "active" : "invited"}, ${ZONES[w.state ?? ""] ?? "America/Chicago"}, ${seen}, ${w.first !== "Jenna"}, now())
      on conflict (lower(email)) do update set level = excluded.level
      returning id`;
    ids[w.first] = row.id;
    await sql`insert into notification_settings (member_id) values (${row.id}) on conflict do nothing`;
    if (w.city || w.candy) {
      await sql`
        insert into profiles (member_id, city, state, practice, birthday_month, birthday_day, years_in_dentistry, kids_count, candy,
                              favorite_color, enneagram, why_dentistry_themes, hardest_part, ask_me_about, coffee_order, recharge)
        values (${row.id}, ${w.city ?? null}, ${w.state ?? null}, ${w.city ? `${w.last} Family Dental` : null}, ${w.bday?.[0] ?? null}, ${w.bday?.[1] ?? null},
                ${w.years ?? null}, ${w.kids ?? null}, ${w.candy ?? null}, ${w.color ?? null}, ${w.enn ?? null}, ${w.why ?? []},
                ${w.hardest ?? null}, ${w.ask ?? null}, ${w.first === "Jenna" ? "Oat milk latte, extra hot" : null}, ${w.first === "Jenna" ? "A long walk with no phone" : null})
        on conflict (member_id) do nothing`;
    }
    if (w.scores) {
      const [e, em, d, l, r] = w.scores;
      await sql`
        insert into assessments (member_id, email, taken_at, energy, emotional, decision, leadership, relationship)
        select ${row.id}, ${email}, '2026-11-20', ${e}, ${em}, ${d}, ${l}, ${r}
        where not exists (select 1 from assessments where member_id = ${row.id})`;
    }
  }

  // Blueprints for most women: a sample 65 page PDF so "Open my pages" lands on the right page.
  const titles: string[] = Array.from({ length: 65 }, (_, i) => `Page ${i + 1}`);
  titles[0] = "The 2027 Becoming Blueprint";
  titles[1] = "Your Becoming Compass";
  for (const m of PROGRAM_MONTHS) for (const p of m.blueprintPages) titles[p.page - 1] = p.title;
  const statements: Record<string, string> = {
    Jenna: "I am becoming a woman who leads from peace, protects her energy, and lets the people she loves see the best of her.",
  };
  for (const w of WOMEN) {
    if (!w.scores || ["Monica", "Whitney"].includes(w.first)) continue;
    const key = await putFile(`blueprints/${ids[w.first]}/blueprint.pdf`, samplePdf(`Prepared for ${w.first} ${w.last}`, titles), "application/pdf");
    const lowest = (["energy", "emotional", "decision", "leadership", "relationship"] as const)[w.scores.indexOf(Math.min(...w.scores))];
    await sql`
      insert into blueprints (member_id, pdf_path, statement, true_north, uploaded_at)
      values (${ids[w.first]}, ${key}, ${statements[w.first] ?? "I am becoming a woman who trusts herself and makes room for her own life."}, ${lowest}, now())
      on conflict (member_id) do nothing`;
  }

  // Library sample files
  const items = await sql<{ slug: string; title: string; file_path: string | null; link_url: string | null }[]>`select slug, title, file_path, link_url from library_items`;
  for (const it of items) {
    if (it.file_path || it.link_url) continue;
    const key = await putFile(`library/${it.slug}.pdf`, samplePdf(it.title, [it.title, "Sample page"]), "application/pdf");
    await sql`update library_items set file_path = ${key} where slug = ${it.slug}`;
  }

  // The Table
  const ago = (h: number) => new Date(clock() - h * 3_600_000);
  const post = async (who: string, room: string, body: string, hoursAgo: number, anonymous = false) => {
    const [p] = await sql<{ id: string }[]>`
      insert into posts (member_id, room, body, anonymous, created_at, updated_at)
      values (${ids[who]}, ${room}, ${body}, ${anonymous}, ${ago(hoursAgo)}, ${ago(hoursAgo)}) returning id`;
    return p.id;
  };
  const reply = (postId: string, who: string, body: string, hoursAgo: number) =>
    sql`insert into replies (post_id, member_id, body, created_at, updated_at, alerted_at) values (${postId}, ${ids[who]}, ${body}, ${ago(hoursAgo)}, ${ago(hoursAgo)}, now())`;
  const react = (type: string, target: string, who: string, kind: string) =>
    sql`insert into reactions (target_type, target_id, member_id, kind) values (${type}, ${target}, ${ids[who]}, ${kind}) on conflict do nothing`;

  const existing = await sql`select 1 from posts limit 1`;
  if (!existing.length) {
    const p1 = await post("Maria", "ask", "How are you handling hygiene recall when you are short a hygienist? We have about 300 patients waiting to be scheduled.", 2);
    await reply(p1, "Priya", "We added two Saturday blocks a month and asked our best hygienist to lead them. It cleared about 80 in six weeks.", 1.5);
    await reply(p1, "Tasha", "Temp agency for three months while we hired. Not cheap, but it saved our recall list.", 1.2);
    await reply(p1, "Rachel", "Texting the list in small batches helped us not get flooded all at once.", 1);
    for (const w of ["Priya", "Tasha", "Erin"]) await react("post", p1, w, "I've been there");
    const p2 = await post("Rachel", "ask", "What do you say in the morning huddle when the day is already behind before it starts?", 26);
    await reply(p2, "Jenna", "I name it out loud: today is tight, here's the one thing that matters most. The team relaxes when I do.", 24);
    for (const w of ["Maria", "Dana", "Kristen", "Hannah"]) await react("post", p2, w, "I've been there");
    const p3 = await post("Dana", "wins", "Signed the lease on our second location today. Terrified and thrilled.", 30);
    for (const w of ["Jenna", "Priya", "Maria", "Tasha", "Sofia"]) await react("post", p3, w, "Celebrate");
    const p4 = await post("Kristen", "heart", "My mom has surgery Tuesday. I would love your prayers and good thoughts.", 20);
    for (const w of ["Jenna", "Erin", "Lauren"]) await react("post", p4, w, "Holding you");
    await post("Sofia", "heart", "Waiting on news about my dad this week. Holding it together at the office, falling apart in the car.", 8, true);
    const p6 = await post("Priya", "pier", "Who wants to share a room in Fort Lauderdale? I'm flying in from Austin the night before.", 50);
    for (const w of ["Jenna", "Maria"]) await react("post", p6, w, "Count me in");
    await post("Erin", "life", "Anyone else find that the hardest part of the day is the 20 minutes after you walk in the door at home?", 70);
    await post("Tasha", "solutions", "We switched to a four day week for the front desk with staggered shifts. Happy to share the schedule template.", 96);
  }

  // The Celebration Wall
  const wallExisting = await sql`select 1 from wall_items limit 1`;
  if (!wallExisting.length) {
    const colors = ["#8A6A3D", "#14233C", "#B98C8C", "#6F7F66", "#A8875A", "#3B4658"];
    let i = 0;
    for (const w of WOMEN.filter((x) => x.word)) {
      const key = await putFile(`wall/${ids[w.first]}/sample.jpg`, await photo(colors[i++ % colors.length], `${w.first}'s board`), "image/jpeg");
      const [item] = await sql<{ id: string }[]>`
        insert into wall_items (member_id, kind, photo_path, word, created_at) values (${ids[w.first]}, 'vision', ${key}, ${w.word!}, ${ago(24 * i)}) returning id`;
      for (const r of ["Jenna", "Maria", "Erin"].filter((x) => x !== w.first)) await react("wall", item.id, r, "Love this");
    }
    const grat: [string, string][] = [
      ["Erin", "A patient who hugged me after her first painless filling."],
      ["Maria", "My hygienist who stayed late without being asked."],
      ["Lauren", "Sunday mornings with nowhere to be."],
      ["Jenna", "This group. Already."],
    ];
    for (const [who, body] of grat) await sql`insert into wall_items (member_id, kind, body) values (${ids[who]}, 'gratitude', ${body})`;
    await sql`insert into wall_items (member_id, kind, body, capacity) values (${ids.Tasha}, 'progress', 'Left the office by 5:30 three days this week.', 'energy')`;
    await sql`insert into wall_items (member_id, kind, body, capacity) values (${ids.Rachel}, 'progress', 'Said no to a committee I did not have room for.', 'decision')`;
  }

  // Book Club, February
  const actions: [string, string][] = [
    ["Maria", "Notice when I am in a catabolic moment and take one breath before I answer."],
    ["Tasha", "Ask my team what energy they want to bring to the day in our huddle."],
    ["Erin", "Five minutes of the breathing practice before my first patient."],
    ["Dana", "Catch myself saying \"I have to\" and switch it to \"I get to.\""],
  ];
  for (const [who, a] of actions) {
    for (const month of [1, 2]) {
      await sql`insert into book_club (member_id, month, opted_in, one_action, share_action) values (${ids[who]}, ${month}, true, ${a}, true) on conflict do nothing`;
    }
  }
  for (const who of ["Jenna", "Priya", "Rachel", "Kristen", "Sofia", "Lauren", "Hannah"]) {
    for (const month of [1, 2]) await sql`insert into book_club (member_id, month, opted_in) values (${ids[who]}, ${month}, true) on conflict do nothing`;
  }

  // Becoming Buddies, Season One
  const pairs = [["Jenna", "Priya"], ["Maria", "Tasha"], ["Monica", "Whitney"], ["Carly", "Dana"], ["Rachel", "Erin"], ["Kristen", "Sofia"], ["Lauren", "Hannah"], ["Natalie", "Grace"], ["Olivia", "Megan"], ["Allison", "Beth"]];
  for (const [n, pair] of pairs.entries()) {
    for (const who of pair) await sql`insert into buddies (season, group_no, member_id) values (1, ${n + 1}, ${ids[who]}) on conflict do nothing`;
  }

  // Leah's February note
  await sql`update months set leah_note = coalesce(leah_note, ${"You don't need more time this month. You need more of you in the time you have. Start small, and be kind to yourself while you do."}) where month = 2`;
  await sql`insert into weekly_questions (week_of, body) values ('2027-02-15', 'What gave you energy this week that you didn''t expect?') on conflict do nothing`;
  await sql`update settings set value = ${sql.json("https://zoom.us/j/0000000000")} where key = 'default_join_link'`;

  // January's replay, so past months show "Watch it again".
  await sql`update months set replay_link = coalesce(replay_link, 'https://zoom.us/rec/share/sample-january') where month = 1`;

  // A Concierge Year private line: a short letter exchange between Priya and Leah.
  const [line] = await sql<{ n: number }[]>`select count(*)::int as n from private_messages where member_id = ${ids.Priya}`;
  if (!line.n) {
    const at = (hoursAgo: number) => new Date(clock() - hoursAgo * 3_600_000);
    await sql`insert into private_messages (member_id, from_leah, body, created_at, read_at) values
      (${ids.Priya}, false, ${"I had the hard conversation with my office manager on Tuesday. I used the three questions from our January session and it went so much better than I feared. Thank you for giving me words when I didn't have any."}, ${at(52)}, ${at(40)}),
      (${ids.Priya}, true, ${"Priya, I'm so proud of you. That conversation took real courage, and you did it with care. Notice how you feel this week now that it isn't sitting on your chest. Would you like to set up a private session before our February gathering?"}, ${at(39)}, ${at(30)}),
      (${ids.Priya}, false, ${"Yes, please. Thursday afternoons are easiest for me."}, ${at(6)}, null)`;
  }

  console.log("Sample women, posts, Wall, Book Club and Buddies added. Sign in as jenna.morales@example.com or leah@example.com.");
}

async function main() {
  await seedProgram();
  if (libraryDirArg) await uploadLibrary(libraryDirArg.split("=")[1]);
  if (SAMPLE) await seedSample();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
