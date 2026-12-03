// Apply SQL files in db/migrations that haven't run yet. `--reset` wipes the database first (local only).
import postgres from "postgres";
import { connection } from "../src/lib/db-config";
import { runMigrations } from "../src/lib/setup/migrations";
import { loadEnv } from "./lib/load-env";

loadEnv();
const { url, ssl } = connection();
const sql = postgres(url, { prepare: false, ssl, onnotice: () => {} });

async function main() {
  if (process.argv.includes("--reset")) {
    if (process.env.NODE_ENV === "production" || /supabase\.(co|com)/.test(url)) {
      throw new Error("Refusing to reset a production database.");
    }
    await sql.unsafe("drop schema if exists public cascade; create schema public;");
    console.log("Database wiped.");
  }
  await runMigrations(sql);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
