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
import { refreshDelivery } from "../src/lib/email/delivery";
import { apartPairs, checkPeople, describePeopleCheck, peopleRows } from "../src/lib/setup/people-check";
import { importMemberList, readMemberListSetting } from "../src/lib/setup/people-import";
import { LIBRARY, seedProgram } from "../src/lib/setup/program-seed";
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
    for (const line of describePeopleCheck(checkPeople(await peopleRows(sql), await apartPairs(sql)))) console.log(line);
  } catch (e) {
    console.log(`People check: skipped this time (${(e as Error).message}).`);
  }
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
        ? `Member list: ${done.added} added, ${done.already} already here, ${done.filled} with scores or words filled in, ${done.held} held back, ${done.unreadable} unreadable lines. Nobody was emailed.`
        : "Member list: this version was already added.",
    );
  }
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
