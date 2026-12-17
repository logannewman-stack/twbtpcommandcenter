// Apply the SQL files in db/migrations that haven't run yet, in name order, each in its own
// transaction. Shared by `npm run db:migrate` and the built-in preview database.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Sql } from "postgres";

// The folder is written out in each call (not passed in), so the build bundles only this folder.
export async function runMigrations(sql: Sql, log: (line: string) => void = console.log): Promise<void> {
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const files = (await readdir(path.join(process.cwd(), "db", "migrations"))).filter((f) => f.endsWith(".sql")).sort();
  const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
  for (const f of files) {
    if (done.has(f)) continue;
    const body = await readFile(path.join(process.cwd(), "db", "migrations", f), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into schema_migrations (name) values (${f})`;
    });
    log(`Applied ${f}`);
  }
  await lockPublicTables(sql);
  log("Migrations up to date.");
}

/**
 * Supabase also publishes every table in the public schema through its own web API, open to
 * anyone holding the project's public key. Row level security with no rules closes that door on
 * every table, new ones included, since this runs after each migration. The Lounge itself is not
 * affected: it connects as the account that owns the tables, which these rules never stop.
 */
async function lockPublicTables(sql: Sql): Promise<void> {
  await sql.unsafe(`
    do $$
    declare t record;
    begin
      for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity loop
        execute format('alter table public.%I enable row level security', t.relname);
      end loop;
    end $$;
  `);
}
