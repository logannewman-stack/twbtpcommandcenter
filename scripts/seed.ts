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
import { attachLibraryFiles, describeLibraryFiles, LIBRARY_BLOB_PREFIX } from "../src/lib/setup/library-files";
import { deliveryCounts, deliveryCountsLine, refreshDelivery } from "../src/lib/email/delivery";
import { TOUR_ASKS_MAX } from "../src/lib/tour";
import { apartPairs, checkPeople, describePeopleCheck, peopleRows } from "../src/lib/setup/people-check";
import { tidyDoubles } from "../src/lib/setup/people-merge";
import { importMemberList, readMemberListSetting } from "../src/lib/setup/people-import";
import { LIBRARY, seedProgram } from "../src/lib/setup/program-seed";
import { describeWeeklyImport, importWeeklyNotes, readWeeklyParts } from "../src/lib/setup/weekly-import";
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

// Where everyone stands, in numbers only (never a name or an address): who has been invited, whose
// invitation reached an inbox, who has come in, and anyone who seems to be in twice. On Vercel it
// first asks Resend what became of the emails it took. Never stops the deploy.
async function peopleReport() {
  try {
    const key = process.env.RESEND_API_KEY;
    if (key && process.env.VERCEL_ENV === "production") {
      const r = await refreshDelivery(sql, key, { limit: 80, budgetMs: 45_000 });
      console.log(
        r.readable
          ? `Email delivery: asked Resend about ${r.checked} ${r.checked === 1 ? "email" : "emails"}.`
          : `Email delivery: Resend takes the emails, but this key can't read what became of them (${r.reason}).`,
      );
    }
    console.log(`Email delivery: ${deliveryCountsLine(await deliveryCounts(sql))}`);
    await tidyDoublesOnce();
    for (const line of describePeopleCheck(checkPeople(await peopleRows(sql), await apartPairs(sql)))) console.log(line);
  } catch (e) {
    console.log(`People check: skipped this time (${(e as Error).message}).`);
  }
  try {
    // Counts only: who has taken the tour to its end, and who will be asked on her next visit.
    const [t] = await sql<{ people: number; taken: number; waiting: number }[]>`
      select count(*)::int as people,
             count(*) filter (where tour_taken_at is not null)::int as taken,
             count(*) filter (where tour_taken_at is null and tour_asks < ${TOUR_ASKS_MAX})::int as waiting
      from members where status in ('invited', 'active')`;
    console.log(`Tour: ${t.taken} of ${t.people} people have taken it. ${t.waiting} will be asked when they next open the Lounge.`);
  } catch (e) {
    console.log(`Tour: not counted this time (${(e as Error).message}).`);
  }
}

// December 2026: two women were each in twice (the member list brought them in under one email, and
// they were then invited under another). Once, on the live site, each such pair is brought together
// where the choice makes itself: the record she comes in with, or was invited at, stays, and her
// scores and everything else on the other record come over to it. At most two pairs; anything less
// clear is left for Leah in People and invitations. Says what it did without a name or an address.
const TIDIED_SETTING = "doubles_tidied_2026_12";
async function tidyDoublesOnce() {
  if (process.env.VERCEL_ENV !== "production") return;
  const [done] = await sql`select 1 from settings where key = ${TIDIED_SETTING}`;
  if (done) return;
  const rows = await peopleRows(sql);
  const here = rows.filter((r) => r.status !== "paused");
  const check = checkPeople(rows, await apartPairs(sql));
  const out = await tidyDoubles(sql, here, check.doubles, 2);
  for (const note of out.notes) console.log(`Doubles: ${note}`);
  if (out.refused) return;
  console.log(`Doubles: ${out.merged} brought together, ${out.left} left for Leah to decide.`);
  await sql`
    insert into settings (key, value, updated_at) values (${TIDIED_SETTING}, ${sql.json({ merged: out.merged, left: out.left, at: new Date().toISOString() })}, now())
    on conflict (key) do nothing`;
}

// BLOB_READ_WRITE_TOKEN: the private Blob store holding copies of Leah's Library PDFs. Each one is
// attached to its Library item the first time there is real file storage to put it in. Never stops
// the deploy: if the copies can't be read this time, Leah can still add them in Leah's Desk.
async function libraryFromBlob() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return;
  const { putFile } = await storage();
  const { env } = await import("../src/lib/env");
  // On Vercel only real file storage will do: a file kept on the build machine is gone at runtime.
  if ((process.env.VERCEL || env.isProduction) && env.storageProvider !== "supabase") {
    console.log("Library PDFs: waiting for file storage (connect Supabase).");
    return;
  }
  try {
    const { get } = await import("@vercel/blob");
    const result = await attachLibraryFiles(
      sql,
      async (slug) => {
        const found = await get(`${LIBRARY_BLOB_PREFIX}${slug}.pdf`, { access: "private", token });
        if (!found || found.statusCode !== 200 || !found.stream) return null;
        return Buffer.from(await new Response(found.stream).arrayBuffer());
      },
      (key, body) => putFile(key, body, "application/pdf"),
    );
    console.log(describeLibraryFiles(result));
  } catch (e) {
    console.log(`Library PDFs: not attached this time (${(e as Error).message}). Leah can add them in Leah's Desk; the next deploy tries again.`);
  }
}

// WEEKLY_NOTES in Vercel: Leah's file of weekly notes (This Week from Leah), loaded once for each
// version of the file. Her words never go into this repo or the log: numbers and dates only. A week
// she changed in Leah's Desk is left as she has it. Never stops the deploy.
async function weeklyNotes() {
  try {
    const { text: file, set, unreadable } = readWeeklyParts(process.env);
    // Set but unreadable (a piece of the value missing, say): say which setting, never what it holds.
    if (unreadable.length) console.log(`Weekly notes: ${unreadable.join(", ")} could not be read, so nothing was loaded from ${unreadable.length === 1 ? "it" : "them"}.`);
    if (set.length > 1) console.log(`Weekly notes: read from ${set.length - unreadable.length} of ${set.length} settings.`);
    if (file) {
      const done = await importWeeklyNotes(sql, file);
      console.log(done ? describeWeeklyImport(done) : "Weekly notes: this version of the file was already loaded.");
    }
    const [n] = await sql<{ weeks: number; first: string | null; last: string | null }[]>`
      select count(*)::int as weeks, to_char(min(week_of), 'FMMonth FMDD') as first, to_char(max(week_of), 'FMMonth FMDD') as last
      from weekly_questions where coalesce(trim(note), '') <> ''`;
    console.log(n.weeks ? `Weekly notes: ${n.weeks} weeks have a note, ${n.first} through ${n.last}.` : "Weekly notes: none yet. Set WEEKLY_NOTES in Vercel, or write them in Leah's Desk.");
  } catch (e) {
    console.log(`Weekly notes: not loaded this time (${(e as Error).message}). The next deploy tries again.`);
  }
}

async function main() {
  await seedProgram(
    sql,
    parseAdminEmails(process.env.ADMIN_EMAIL || (SAMPLE ? "leah@example.com" : "")),
    console.log,
    parseAdminEmails(process.env.TEAM_EMAIL || (SAMPLE ? "Sam Rivers <sam.team@example.com>" : ""), { firstIsLeah: false }),
  );
  const { ensureBucket } = await storage();
  console.log(await ensureBucket());
  // MEMBER_LIST in Vercel: rows from Leah's member list, brought in once per version. Counts only in the log.
  const memberList = readMemberListSetting(process.env.MEMBER_LIST);
  if (memberList) {
    const done = await importMemberList(sql, memberList);
    console.log(
      done
        ? `Member list: ${done.added} added, ${done.already} already here, ${done.filled} with scores or words filled in, ${done.held} held back, ${done.twins} left out because they look like someone already here, ${done.unreadable} unreadable lines. Nobody was emailed.`
        : "Member list: this version was already added.",
    );
  }
  await weeklyNotes();
  if (libraryDirArg) await uploadLibrary(libraryDirArg.split("=")[1]);
  await libraryFromBlob();
  await peopleReport();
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
