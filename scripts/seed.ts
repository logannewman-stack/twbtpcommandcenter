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

async function main() {
  await seedProgram(
    sql,
    parseAdminEmails(process.env.ADMIN_EMAIL || (SAMPLE ? "leah@example.com" : "")),
    console.log,
    parseAdminEmails(process.env.TEAM_EMAIL || (SAMPLE ? "Sam Rivers <sam.team@example.com>" : ""), { firstIsLeah: false }),
  );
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
