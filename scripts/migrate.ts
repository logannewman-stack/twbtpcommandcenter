// Apply SQL files in db/migrations that haven't run yet. `--reset` wipes the database first (local only).
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import { sslFor } from "../src/lib/db-ssl";
import { loadEnv } from "./lib/load-env";

loadEnv();
const url = process.env.DATABASE_URL ?? "postgres://lounge:lounge@localhost:5432/owners_lounge";
const sql = postgres(url, { prepare: false, ssl: sslFor(url), onnotice: () => {} });

async function main() {
  if (process.argv.includes("--reset")) {
    if (process.env.NODE_ENV === "production" || /supabase\.(co|com)/.test(url)) {
      throw new Error("Refusing to reset a production database.");
    }
    await sql.unsafe("drop schema if exists public cascade; create schema public;");
    console.log("Database wiped.");
  }
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
  for (const f of files) {
    if (done.has(f)) continue;
    const body = await readFile(path.join(dir, f), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into schema_migrations (name) values (${f})`;
    });
    console.log(`Applied ${f}`);
  }
  console.log("Migrations up to date.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
