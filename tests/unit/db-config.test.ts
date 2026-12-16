import { describe, expect, it } from "vitest";
import { cleanDatabaseUrl, connection, databaseUrlFromEnv, readSetting, sslFor } from "@/lib/db-config";

const SUPA = "postgres://postgres.abc:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres";

describe("databaseUrlFromEnv", () => {
  it("prefers DATABASE_URL and falls back to Vercel's POSTGRES_URL", () => {
    expect(databaseUrlFromEnv({ DATABASE_URL: "postgres://a/x", POSTGRES_URL: "postgres://b/y" })).toBe("postgres://a/x");
    expect(databaseUrlFromEnv({ POSTGRES_URL: "postgres://b/y" })).toBe("postgres://b/y");
    expect(databaseUrlFromEnv({ DATABASE_URL: "  " })).toBeUndefined();
  });

  it("finds a database connected with a prefix in Vercel's Storage tab", () => {
    const e = { STORAGE_POSTGRES_URL: "postgres://c/z", STORAGE_POSTGRES_URL_NON_POOLING: "postgres://d/z" };
    expect(databaseUrlFromEnv(e)).toBe("postgres://c/z");
    expect(databaseUrlFromEnv({ ...e, POSTGRES_URL: "postgres://b/y" })).toBe("postgres://b/y");
    expect(databaseUrlFromEnv({ TEST_DATABASE_URL: "postgres://t/t", SHADOW_DATABASE_URL: "postgres://s/s" })).toBeUndefined();
  });
});

describe("readSetting", () => {
  it("prefers the plain name, then a prefixed one that isn't for the browser", () => {
    expect(readSetting("SUPABASE_URL", { SUPABASE_URL: "https://a", STORAGE_SUPABASE_URL: "https://b" })).toBe("https://a");
    expect(readSetting("SUPABASE_URL", { STORAGE_NEXT_PUBLIC_SUPABASE_URL: "https://p", STORAGE_SUPABASE_URL: "https://b" })).toBe("https://b");
    expect(readSetting("SUPABASE_SERVICE_ROLE_KEY", { LOUNGE_SUPABASE_SERVICE_ROLE_KEY: "k" })).toBe("k");
    expect(readSetting("SUPABASE_SECRET_KEY", { NOT_IT: "x" })).toBeUndefined();
  });
});

describe("cleanDatabaseUrl", () => {
  it("drops settings meant for other tools and keeps sslmode", () => {
    expect(cleanDatabaseUrl(`${SUPA}?sslmode=require&supa=base-pooler.x`)).toBe(`${SUPA}?sslmode=require`);
    expect(cleanDatabaseUrl(`${SUPA}?pgbouncer=true`)).toBe(SUPA);
  });
});

describe("sslFor", () => {
  it("encrypts any database that is not on this machine", () => {
    expect(sslFor(SUPA)).toBe("require");
  });
  it("leaves a local database alone", () => {
    expect(sslFor("postgres://lounge:lounge@localhost:5432/owners_lounge")).toBe(false);
    expect(sslFor("postgres://lounge:lounge@127.0.0.1:5432/owners_lounge")).toBe(false);
  });
  it("follows the connection string when it names an sslmode", () => {
    expect(sslFor("postgres://u:p@db.example.com/x?sslmode=disable")).toBe(false);
  });
});

describe("connection", () => {
  it("cleans the integration's string and lets its sslmode decide", () => {
    expect(connection({ POSTGRES_URL: `${SUPA}?sslmode=require&supa=base-pooler.x` })).toEqual({ url: `${SUPA}?sslmode=require`, ssl: false });
    expect(connection({ DATABASE_URL: SUPA })).toEqual({ url: SUPA, ssl: "require" });
  });
});
