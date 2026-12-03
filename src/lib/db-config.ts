/**
 * Where the database is, and how to reach it. Shared by the app and the scripts, so it reads
 * process.env directly and imports nothing server only.
 *
 * DATABASE_URL is what we set by hand. POSTGRES_URL is what Vercel's Supabase integration sets
 * when the database is added from Vercel's Storage tab, so either works.
 */
type Vars = Record<string, string | undefined>;

export function databaseUrlFromEnv(e: Vars = process.env): string | undefined {
  for (const name of ["DATABASE_URL", "POSTGRES_URL"]) {
    const v = e[name];
    if (v && v.trim()) return v.trim();
  }
  return undefined;
}

/**
 * Connection strings copied from hosting dashboards can carry extra settings for other tools
 * (Supabase adds `supa=base-pooler.x`, Prisma adds `pgbouncer=true`). Our Postgres client would
 * hand those to the server, which refuses them, so only `sslmode` is kept.
 */
export function cleanDatabaseUrl(url: string): string {
  try {
    const u = new URL(url);
    const sslmode = u.searchParams.get("sslmode");
    u.search = "";
    if (sslmode) u.searchParams.set("sslmode", sslmode);
    return u.toString();
  } catch {
    return url;
  }
}

/** Any database that is not on this machine is reached over an encrypted connection. */
export function sslFor(url: string): "require" | false {
  if (/[?&]sslmode=/.test(url)) return false; // the string says what it wants; postgres.js reads it
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host === "" ? false : "require";
  } catch {
    return false;
  }
}

export const LOCAL_DATABASE_URL = "postgres://lounge:lounge@localhost:5432/owners_lounge";

/** The cleaned address and its encryption setting, ready for postgres(). */
export function connection(e: Vars = process.env): { url: string; ssl: "require" | false } {
  const url = cleanDatabaseUrl(databaseUrlFromEnv(e) ?? LOCAL_DATABASE_URL);
  return { url, ssl: sslFor(url) };
}
