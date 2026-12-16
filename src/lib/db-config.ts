/**
 * Where the database is, and how to reach it. Shared by the app and the scripts, so it reads
 * process.env directly and imports nothing server only.
 *
 * DATABASE_URL is what we set by hand. POSTGRES_URL is what Vercel's Supabase integration sets
 * when the database is added from Vercel's Storage tab, so either works.
 */
type Vars = Record<string, string | undefined>;

/**
 * A setting by its name, or, when it isn't there, by the same name with a prefix in front.
 * Vercel's Storage tab offers a prefix when a database is connected (STORAGE_POSTGRES_URL in
 * place of POSTGRES_URL), so a connection made either way is found.
 */
export function readSetting(name: string, e: Vars = process.env): string | undefined {
  const exact = e[name]?.trim();
  if (exact) return exact;
  const prefixed = Object.keys(e)
    .filter((k) => k.endsWith(`_${name}`) && e[k]?.trim())
    .sort((a, b) => Number(a.includes("NEXT_PUBLIC")) - Number(b.includes("NEXT_PUBLIC")) || a.localeCompare(b));
  return prefixed.length ? e[prefixed[0]]!.trim() : undefined;
}

export function databaseUrlFromEnv(e: Vars = process.env): string | undefined {
  for (const name of ["DATABASE_URL", "POSTGRES_URL"]) {
    const v = e[name];
    if (v && v.trim()) return v.trim();
  }
  // Only the name Vercel's Supabase connection sets: a stray *_DATABASE_URL (a test or shadow
  // database) must never be mistaken for the live one.
  return readSetting("POSTGRES_URL", e);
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
