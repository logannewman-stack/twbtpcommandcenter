// Twenty sample women for previews: locally (npm run db:sample) and, before anyone is invited,
// on the live site from Leah's Desk. Shared by the app and the seed script, so nothing here is
// server only.
import sharp from "sharp";
import type { Sql } from "postgres";
import { PROGRAM_MONTHS } from "./program";
import { samplePdf } from "./sample-pdf";
import { deleteFile, putFile } from "./storage";
import { now, programMonth } from "./time";

/** Every sample woman's address ends here. Email is never sent to it (see email/send.ts). */
export const SAMPLE_DOMAIN = "example.com";
const SAMPLE_PREFIX = "sample/";
const SAMPLE_FEB_NOTE = "You don't need more time this month. You need more of you in the time you have. Start small, and be kind to yourself while you do.";
const SAMPLE_QUESTION = "What gave you energy this week that you didn't expect?";
// Stand ins for This Week from Leah, so the preview has a card, an earlier week and a week to come.
// They say plainly that they are samples: Leah's own notes are never in this repo.
const SAMPLE_WEEK_TITLE = "A sample note";
const SAMPLE_WEEK_QUESTION = "A sample question";
const SAMPLE_WEEKS = [
  {
    week: "2027-02-01",
    title: `${SAMPLE_WEEK_TITLE} from an earlier week`,
    note: "This is a stand in for one of Leah's Monday notes, here so the preview has an earlier week to read back. A real note is a few lines, matched to the month's theme.",
    one: "A sample of one small thing to try.",
    question: `${SAMPLE_WEEK_QUESTION} from an earlier week: what gave you energy lately?`,
    line: "A sample line to carry through the week.",
  },
  {
    week: "2027-02-08",
    title: `${SAMPLE_WEEK_TITLE} for this week`,
    note: "This is a stand in for Leah's note for the week, here so the preview shows how the card reads. A real note is a few lines, matched to the month's theme, and a new one arrives each Monday morning.",
    one: "A sample of one small thing to try this week.",
    question: `${SAMPLE_WEEK_QUESTION} for the week: what would you love more of this month?`,
    line: "A sample line to carry through the week.",
  },
  {
    week: "2027-02-15",
    title: `${SAMPLE_WEEK_TITLE} for a week to come`,
    note: "This is a stand in for a note that is written and waiting. Nobody sees it until its Monday morning. This is a session week, so the gathering will show under the note.",
    one: "A sample of one small thing to try that week.",
    question: SAMPLE_QUESTION,
    line: "A sample line for a week to come.",
  },
];
const SAMPLE_JOIN_LINK = "https://zoom.us/j/0000000000";
const SAMPLE_REPLAY = "https://zoom.us/rec/share/sample-january";
/** A Blueprint note Jenna keeps to herself: only she ever sees it (the tests check Leah can't). */
export const SAMPLE_PRIVATE_NOTE = "Home for dinner four nights a week by March. Just for me for now.";

/** A sample woman is a member (never an admin) with an @example.com address. */
const isSample = (sql: Sql) => sql`role = 'member' and lower(email) like ${"%@" + SAMPLE_DOMAIN}`;
/** Sample course clients are taken away with the sample women. */
const isSampleClient = (sql: Sql) => sql`role = 'client' and lower(email) like ${"%@" + SAMPLE_DOMAIN}`;
const SAMPLE_COURSE_PREFIX = "sample-";

export async function sampleWomenCount(sql: Sql): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from members where ${isSample(sql)}`;
  return n;
}

/** Women who are not samples and not the team: real members. */
export async function realWomenCount(sql: Sql): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from members where role = 'member' and lower(email) not like ${"%@" + SAMPLE_DOMAIN}`;
  return n;
}

/** Takes away every sample woman and everything she brought, and the stand in links she set. */
export async function removeSampleWomen(sql: Sql): Promise<number> {
  const women = await sql<{ id: string }[]>`select id from members where ${isSample(sql)}`;
  const clients = await sql<{ id: string }[]>`select id from members where ${isSampleClient(sql)}`;
  const ids = [...women, ...clients].map((w) => w.id);
  const files: string[] = [];
  for (const r of await sql<{ p: string | null }[]>`
    select l.video_path as p from course_lessons l join courses c on c.id = l.course_id where c.slug like ${SAMPLE_COURSE_PREFIX + "%"}
    union all
    select f.file_path from lesson_files f join course_lessons l on l.id = f.lesson_id join courses c on c.id = l.course_id
      where c.slug like ${SAMPLE_COURSE_PREFIX + "%"}`)
    if (r.p) files.push(r.p);
  if (ids.length) {
    for (const r of await sql<{ p: string | null }[]>`select pdf_path as p from blueprints where member_id in ${sql(ids)}`) if (r.p) files.push(r.p);
    for (const r of await sql<{ p: string | null }[]>`select photo_path as p from wall_items where member_id in ${sql(ids)}`) if (r.p) files.push(r.p);
    for (const r of await sql<{ p: string | null }[]>`select photo_path as p from posts where member_id in ${sql(ids)}`) if (r.p) files.push(r.p);
  }
  for (const r of await sql<{ p: string }[]>`select file_path as p from library_items where file_path like ${SAMPLE_PREFIX + "%"}`) files.push(r.p);

  await sql.begin(async (tx) => {
    if (ids.length) await tx`delete from members where id in ${tx(ids)}`;
    // Reactions point at posts, replies and Wall items without a foreign key; clear any left behind.
    await tx`delete from reactions where target_type = 'post' and target_id not in (select id from posts)`;
    await tx`delete from reactions where target_type = 'reply' and target_id not in (select id from replies)`;
    await tx`delete from reactions where target_type = 'wall' and target_id not in (select id from wall_items)`;
    await tx`update library_items set file_path = null where file_path like ${SAMPLE_PREFIX + "%"}`;
    await tx`delete from courses where slug like ${SAMPLE_COURSE_PREFIX + "%"}`;
    await tx`delete from coaching_groups g where g.name = ${SAMPLE_GROUP}
             and not exists (select 1 from coaching_group_members gm where gm.group_id = g.id)`;
    await tx`update months set leah_note = null where leah_note = ${SAMPLE_FEB_NOTE}`;
    await tx`update months set replay_link = null where replay_link = ${SAMPLE_REPLAY}`;
    // Only the samples' own weeks go. A week that carries a note of Leah's stays, whatever its question says.
    await tx`
      delete from weekly_questions where (body = ${SAMPLE_QUESTION} or body like ${SAMPLE_WEEK_QUESTION + "%"})
        and (coalesce(trim(title), '') = '' or title like ${SAMPLE_WEEK_TITLE + "%"})`;
    await tx`update weekly_questions set title = null, note = null, one_thing = null, line = null where title like ${SAMPLE_WEEK_TITLE + "%"}`;
    await tx`update settings set value = ${tx.json("")} where key = 'default_join_link' and value = ${tx.json(SAMPLE_JOIN_LINK)}`;
  });
  for (const f of files) await deleteFile(f).catch(() => undefined);
  return women.length;
}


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

async function photo(color: string, label: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100"><rect width="100%" height="100%" fill="${color}"/>
    <rect x="60" y="60" width="780" height="980" fill="none" stroke="#FBF8F2" stroke-width="4"/>
    <text x="450" y="560" font-family="Georgia" font-size="64" fill="#FBF8F2" text-anchor="middle">${label}</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}

/** Sample activity is dated relative to today (or LOUNGE_TODAY locally), so it always looks lived in. */
const clock = () => now().getTime();

/**
 * Fills the Lounge with twenty sample women, their posts, Wall, Book Club, Buddies and a private
 * line, so the Lounge can be seen lived in before anyone is invited. Every sample woman has an
 * @example.com address, which never receives email, and removeSampleWomen takes all of it away.
 * With `files: false` (no file storage yet) it leaves out the PDFs and photos.
 */
export async function fillSampleWomen(sql: Sql, opts: { files: boolean }): Promise<string> {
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
  const words = ["Steady", "Enjoy", "Focus", "Breathe", "Trust", "Room", "Brave", "Light"];
  let wi = 0;
  for (const w of WOMEN) {
    if (!w.scores || ["Monica", "Whitney"].includes(w.first)) continue;
    const word = w.first === "Jenna" ? "Peace" : words[wi++ % words.length];
    const key = opts.files
      ? await putFile(`${SAMPLE_PREFIX}blueprints/${w.first.toLowerCase()}.pdf`, samplePdf(`Prepared for ${w.first} ${w.last}`, titles), "application/pdf")
      : null;
    const lowest = (["energy", "emotional", "decision", "leadership", "relationship"] as const)[w.scores.indexOf(Math.min(...w.scores))];
    await sql`
      insert into blueprints (member_id, pdf_path, statement, true_north, word, uploaded_at)
      values (${ids[w.first]}, ${key}, ${statements[w.first] ?? "I am becoming a woman who trusts herself and makes room for her own life."}, ${lowest}, ${word}, now())
      on conflict (member_id) do nothing`;
  }

  // Library sample files
  const items = await sql<{ slug: string; title: string; file_path: string | null; link_url: string | null }[]>`select slug, title, file_path, link_url from library_items`;
  for (const it of opts.files ? items : []) {
    if (it.file_path || it.link_url) continue;
    const key = await putFile(`${SAMPLE_PREFIX}library/${it.slug}.pdf`, samplePdf(it.title, [it.title, "Sample page"]), "application/pdf");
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
    for (const w of opts.files ? WOMEN.filter((x) => x.word) : []) {
      const key = await putFile(`${SAMPLE_PREFIX}wall/${w.first.toLowerCase()}.jpg`, await photo(colors[i++ % colors.length], `${w.first}'s board`), "image/jpeg");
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
    for (const [i, [who, body]] of grat.entries()) await sql`insert into wall_items (member_id, kind, body, created_at) values (${ids[who]}, 'gratitude', ${body}, ${ago(20 + 30 * i)})`;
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
  await sql`update months set leah_note = coalesce(leah_note, ${SAMPLE_FEB_NOTE}) where month = 2`;
  await sql`insert into weekly_questions (week_of, body) values ('2027-02-15', ${SAMPLE_QUESTION}) on conflict do nothing`;
  // Sample weekly notes, only for a week that has no note of its own and that Leah hasn't touched. A question already there stays.
  for (const w of SAMPLE_WEEKS) {
    await sql`
      insert into weekly_questions (week_of, body, title, note, one_thing, line, month)
      values (${w.week}, ${w.question}, ${w.title}, ${w.note}, ${w.one}, ${w.line}, 2)
      on conflict (week_of) do update set title = excluded.title, note = excluded.note, one_thing = excluded.one_thing, line = excluded.line, month = excluded.month
      where weekly_questions.title is null and weekly_questions.edited_at is null and weekly_questions.question_edited_at is null`;
  }
  // A stand in join link, only where Leah hasn't set her own.
  await sql`update settings set value = ${sql.json(SAMPLE_JOIN_LINK)} where key = 'default_join_link' and value = ${sql.json("")}`;

  // January's replay, so past months show "Watch it again".
  await sql`update months set replay_link = coalesce(replay_link, ${SAMPLE_REPLAY}) where month = 1`;

  // Their year so far: first steps, a one thing for each month, and a few Blueprint notes.
  // Jenna keeps her first steps open (so her Welcome guide shows) and has a note she keeps to herself.
  const upTo = programMonth(now(), "America/Chicago");
  const keys = ["strong15", "joy", "huddle"];
  const reading = new Set(["Maria", "Tasha", "Erin", "Dana", "Priya", "Rachel", "Kristen", "Sofia", "Lauren", "Hannah"]);
  for (const [i, w] of WOMEN.entries()) {
    if (["Beth", "Whitney"].includes(w.first)) continue;
    if (!["Jenna", "Allison", "Megan"].includes(w.first)) {
      await sql`
        update members set calendar_fetched_at = coalesce(calendar_fetched_at, ${new Date(clock() - (20 + i) * 86_400_000)}),
          library_seen_at = coalesce(library_seen_at, ${new Date(clock() - (3 + (i % 5)) * 86_400_000)})
        where id = ${ids[w.first]}`;
    }
    for (let month = 1; month <= upTo; month++) {
      if (month === upTo && ["Jenna", "Allison", "Megan", "Carly", "Natalie"].includes(w.first)) continue;
      const choice = reading.has(w.first) && (i + month) % 3 !== 0 ? "book" : keys[(i + month) % keys.length];
      await sql`insert into one_things (member_id, month, choice) values (${ids[w.first]}, ${month}, ${choice}) on conflict do nothing`;
    }
  }
  const notes: [string, number, boolean, string][] = [
    ["Maria", 1, true, "The breathing practice is helping more than I expected. I'd love to talk about keeping it going on the full days."],
    ["Tasha", upTo, true, "I left by 5:30 three days this week and my team handled everything. I want to protect this."],
    ["Dana", 1, true, "Saying \"I get to\" instead of \"I have to\" sounds small, but it changed how my Mondays feel."],
    ["Jenna", 1, false, SAMPLE_PRIVATE_NOTE],
  ];
  // Written partway through its month (this month: a few days ago).
  const noteAt = (month: number) => new Date(clock() - ((upTo - month) * 24 + 3) * 86_400_000);
  for (const [who, month, shared, body] of notes) {
    await sql`
      insert into notes (member_id, month, body, shared_with_leah, created_at, updated_at)
      select ${ids[who]}, ${month}, ${body}, ${shared}, ${noteAt(month)}, ${noteAt(month)}
      where not exists (select 1 from notes where member_id = ${ids[who]} and body = ${body})`;
  }

  // A Concierge Year private line: a short letter exchange between Priya and Leah.
  const [line] = await sql<{ n: number }[]>`select count(*)::int as n from private_messages where member_id = ${ids.Priya}`;
  if (!line.n) {
    const at = (hoursAgo: number) => new Date(clock() - hoursAgo * 3_600_000);
    await sql`insert into private_messages (member_id, from_leah, body, created_at, read_at) values
      (${ids.Priya}, false, ${"I had the hard conversation with my office manager on Tuesday. I used the three questions from our January session and it went so much better than I feared. Thank you for giving me words when I didn't have any."}, ${at(52)}, ${at(40)}),
      (${ids.Priya}, true, ${"Priya, I'm so proud of you. That conversation took real courage, and you did it with care. Notice how you feel this week now that it isn't sitting on your chest. Would you like to set up a private session before our February gathering?"}, ${at(39)}, ${at(30)}),
      (${ids.Priya}, false, ${"Yes, please. Thursday afternoons are easiest for me."}, ${at(6)}, null)`;
  }

  await fillSampleCourses(sql, ids, opts);
  await fillSampleCoaching(sql, ids);
  // Sample women, and Kelly, have already taken the tour; real women are never touched here.
  await sql`update members set tour_seen_at = coalesce(tour_seen_at, now()), tour_taken_at = coalesce(tour_taken_at, now())
            where lower(email) like ${"%@" + SAMPLE_DOMAIN} or lower(email) = ${SAMPLE_CLIENT_EMAIL.toLowerCase()}`;

  return opts.files
    ? "Twenty sample women are in the Lounge, with posts, the Wall, Book Club, Buddies and Blueprints."
    : "Twenty sample women are in the Lounge. Their photos and PDFs will appear once file storage is connected.";
}


// Sample courses ---------------------------------------------------------------------------------

/** A course client in the preview: someone who takes Leah's courses but isn't in the Lounge. */
export const SAMPLE_CLIENT_EMAIL = "kelly.hart@example.com";

const SAMPLE_COURSE = {
  slug: "sample-calm-mornings",
  title: "Calm Mornings, Steady Days",
  subtitle: "Four short lessons for owners who start the day already behind",
  description:
    "Most of us walk into the practice already carrying the whole day. This short course is about the first hour: what you protect, what you let go of, and how you set the tone for everyone who works with you.\n\nEach lesson takes about fifteen minutes. Watch, read, and try the one small thing at the end before the next lesson.",
  lessons: [
    {
      title: "Where your morning really goes",
      summary: "A gentle look at the first hour, without judging it.",
      body: "Before we change anything, we notice. For the next three mornings, jot down what you do in the first hour after you wake up and the first hour at the practice.\n\nNo fixing yet. Just notice what fills the space, and how you feel when you walk in the door.\n\nThe worksheet below has a simple page for this.",
      file: "Morning notes worksheet",
    },
    {
      title: "The one thing you protect",
      summary: "Choosing a single anchor for your first hour.",
      body: "Look back at your notes. Is there one thing that, when it happens, makes the whole day steadier? A walk, a quiet coffee, ten minutes before the huddle with your door closed.\n\nChoose one. Just one. Protect it for a week, and notice what changes.",
    },
    {
      title: "Setting the tone at the huddle",
      summary: "How your first five minutes with the team shape their day.",
      body: "Your team reads you before you say a word. This lesson walks through a calm, three part huddle: one win from yesterday, one thing to watch today, and one way we'll take care of each other.\n\nTry it three times this week.",
      file: "Three part huddle card",
    },
    {
      title: "When the morning goes sideways",
      summary: "A kind plan for the days that don't go to plan.",
      body: "Some mornings will still go sideways: a sick child, a cancelled patient, a broken compressor. The goal isn't a perfect morning. It's coming back to yourself quickly.\n\nWrite down your two minute reset: one breath, one sentence you tell yourself, one next step.",
    },
  ],
};

const SAMPLE_DRAFT = {
  slug: "sample-leading-through-change",
  title: "Leading Your Team Through Change",
  subtitle: "A draft Leah is still building",
  lessons: ["Telling your team what's changing", "Listening for what they're afraid of"],
};

/**
 * Two sample courses: one published, open to the Leadership Legacy and Concierge Year and given to
 * Kelly, a sample course client; and one still a draft. Lessons are dated so a few are done.
 */
async function fillSampleCourses(sql: Sql, ids: Record<string, string>, opts: { files: boolean }): Promise<void> {
  const [kelly] = await sql<{ id: string }[]>`
    insert into members (first_name, last_name, email, role, level, status, time_zone, last_seen_at, guide_dismissed, invited_at)
    values ('Kelly', 'Hart', ${SAMPLE_CLIENT_EMAIL}, 'client', 'becoming', 'active', 'America/Chicago', ${new Date(clock() - 86_400_000)}, true, now())
    on conflict (lower(email)) do update set role = 'client'
    returning id`;
  await sql`insert into notification_settings (member_id) values (${kelly.id}) on conflict do nothing`;

  const [have] = await sql<{ n: number }[]>`select count(*)::int as n from courses where slug = ${SAMPLE_COURSE.slug}`;
  if (have.n) return;

  const [course] = await sql<{ id: string }[]>`
    insert into courses (slug, title, subtitle, description, cover_tone, status, levels, sort)
    values (${SAMPLE_COURSE.slug}, ${SAMPLE_COURSE.title}, ${SAMPLE_COURSE.subtitle}, ${SAMPLE_COURSE.description}, 'navy', 'published', ${["legacy", "concierge"]}, 10)
    returning id`;
  const lessonIds: string[] = [];
  for (const [i, l] of SAMPLE_COURSE.lessons.entries()) {
    const [row] = await sql<{ id: string }[]>`
      insert into course_lessons (course_id, title, summary, body, sort) values (${course.id}, ${l.title}, ${l.summary}, ${l.body}, ${(i + 1) * 10})
      returning id`;
    lessonIds.push(row.id);
    if (l.file && opts.files) {
      const pdf = samplePdf(l.file, [l.file, "Your notes"]);
      const path = await putFile(`${SAMPLE_PREFIX}courses/${course.id}/${i + 1}-worksheet.pdf`, pdf, "application/pdf");
      await sql`insert into lesson_files (lesson_id, name, file_path, size_bytes) values (${row.id}, ${l.file}, ${path}, ${pdf.length})`;
    }
  }
  await sql`insert into course_grants (course_id, member_id) values (${course.id}, ${kelly.id}) on conflict do nothing`;
  const done = (who: string, n: number, daysAgo: number) =>
    lessonIds.slice(0, n).map((lessonId, i) => sql`
      insert into lesson_progress (member_id, lesson_id, completed_at)
      values (${who}, ${lessonId}, ${new Date(clock() - (daysAgo + (n - i) * 2) * 86_400_000)}) on conflict do nothing`);
  await Promise.all([...done(kelly.id, 1, 1), ...(ids.Jenna ? done(ids.Jenna, 2, 3) : []), ...(ids.Priya ? done(ids.Priya, 4, 5) : [])]);

  const [draft] = await sql<{ id: string }[]>`
    insert into courses (slug, title, subtitle, cover_tone, status, sort)
    values (${SAMPLE_DRAFT.slug}, ${SAMPLE_DRAFT.title}, ${SAMPLE_DRAFT.subtitle}, 'blush', 'draft', 20)
    returning id`;
  for (const [i, title] of SAMPLE_DRAFT.lessons.entries()) {
    await sql`insert into course_lessons (course_id, title, sort) values (${draft.id}, ${title}, ${(i + 1) * 10})`;
  }
}

export const SAMPLE_GROUP = "Spring Mastermind";

/**
 * Kelly is coached one on one (so she has a private line with Leah), and a sample group mixes her
 * with three Lounge women, with a few posts on its table.
 */
async function fillSampleCoaching(sql: Sql, ids: Record<string, string>): Promise<void> {
  const [kelly] = await sql<{ id: string }[]>`update members set coaching = true where lower(email) = ${SAMPLE_CLIENT_EMAIL} returning id`;
  if (!kelly) return;
  const at = (hoursAgo: number) => new Date(clock() - hoursAgo * 3_600_000);
  const [line] = await sql<{ n: number }[]>`select count(*)::int as n from private_messages where member_id = ${kelly.id}`;
  if (!line.n) {
    await sql`insert into private_messages (member_id, from_leah, body, created_at, read_at) values
      (${kelly.id}, false, ${"Quick note before Thursday: I said no to the Saturday hours. I felt guilty for about an hour and then I felt free."}, ${at(30)}, ${at(28)}),
      (${kelly.id}, true, ${"Kelly, that is exactly the boundary we talked about. Notice the freedom, and let's talk Thursday about what you'll do with the time."}, ${at(27)}, null)`;
  }

  const [have] = await sql<{ n: number }[]>`select count(*)::int as n from coaching_groups where name = ${SAMPLE_GROUP}`;
  if (have.n) return;
  const [group] = await sql<{ id: string }[]>`
    insert into coaching_groups (name, about) values (${SAMPLE_GROUP}, ${"Six owners, twelve weeks, one honest table. We meet with Leah every other Tuesday."})
    returning id`;
  const who: Record<string, string> = { Kelly: kelly.id, Jenna: ids.Jenna, Tasha: ids.Tasha, Dana: ids.Dana };
  for (const id of Object.values(who)) {
    if (id) await sql`insert into coaching_group_members (group_id, member_id, added_at, seen_at) values (${group.id}, ${id}, ${at(24 * 20)}, ${at(12)}) on conflict do nothing`;
  }
  const post = async (author: string, hoursAgo: number, body: string) => {
    const [row] = await sql<{ id: string }[]>`
      insert into group_posts (group_id, member_id, body, created_at) values (${group.id}, ${who[author]}, ${body}, ${at(hoursAgo)}) returning id`;
    return row.id;
  };
  const reply = (postId: string, author: string, hoursAgo: number, body: string) =>
    sql`insert into group_replies (post_id, member_id, body, created_at) values (${postId}, ${who[author]}, ${body}, ${at(hoursAgo)})`;
  const hire = await post("Tasha", 30, "I'm finally interviewing associates next week. What's the one question you wish you'd asked before your last hire?");
  await reply(hire, "Dana", 26, "Ask them to tell you about a time they disagreed with a doctor and what they did next. You learn a lot from how they answer.");
  await reply(hire, "Kelly", 20, "Saving this. I'm a year behind you on the same road.");
  const win = await post("Kelly", 8, "Small win: I left at five, three days this week, and nothing fell apart. Thank you for the push last time we met.");
  await reply(win, "Jenna", 5, "That's huge, Kelly. Protect it.");
}
