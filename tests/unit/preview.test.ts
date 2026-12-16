import { afterEach, describe, expect, it, vi } from "vitest";
import { assessmentUrl, env, loungeUrl, PREVIEW_TODAY } from "@/lib/env";
import { PERSONAS, personaFor } from "@/lib/preview";

afterEach(() => vi.unstubAllEnvs());

describe("preview mode", () => {
  it("is on for the live site only while no database is connected", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOUNGE_DEMO", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("POSTGRES_URL", "");
    expect(env.demo).toBe(true);
    vi.stubEnv("POSTGRES_URL", "postgres://u:p@db.example.com:6543/postgres");
    expect(env.demo).toBe(false);
  });

  it("stays off in local work unless asked for, and can be forced either way", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("POSTGRES_URL", "");
    vi.stubEnv("LOUNGE_DEMO", "");
    expect(env.demo).toBe(false);
    vi.stubEnv("LOUNGE_DEMO", "on");
    expect(env.demo).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOUNGE_DEMO", "off");
    expect(env.demo).toBe(false);
  });

  it("shows a set day, keeps files locally and never needs a secret to be set", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOUNGE_DEMO", "on");
    vi.stubEnv("LOUNGE_TODAY", "");
    vi.stubEnv("APP_SECRET", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("STORAGE_PROVIDER", "supabase");
    expect(env.todayOverride).toBe(PREVIEW_TODAY);
    expect(env.storageProvider).toBe("local");
    expect(env.appSecret).toMatch(/^[0-9a-f]{64}$/);
    expect(env.appSecret).toBe(env.appSecret);
  });
});

describe("personaFor", () => {
  it("finds each woman by key and falls back to the first", () => {
    expect(personaFor("priya").name).toBe("Priya");
    expect(personaFor("nobody")).toBe(PERSONAS[0]);
    expect(personaFor(undefined)).toBe(PERSONAS[0]);
    expect(PERSONAS.every((p) => p.email.endsWith("@example.com"))).toBe(true);
  });
});

describe("links to Leah's site", () => {
  it("send the Capacity Assessment to Leah's site wherever the Lounge itself is served", () => {
    for (const app of ["https://twbtpcommandcenter.vercel.app", "https://www.thewomanbehindthepractice.com"]) {
      vi.stubEnv("APP_URL", app);
      expect(assessmentUrl()).toBe("https://www.thewomanbehindthepractice.com/assessment");
      expect(loungeUrl("/login")).toBe(`${app}/lounge/login`);
    }
  });
});

describe("email on the live site", () => {
  it("turns on with Resend's key alone, and stays off without it", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOUNGE_DEMO", "off");
    vi.stubEnv("EMAIL_PROVIDER", "");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(env.emailProvider).toBe("console");
    expect(env.canSendEmail).toBe(false);
    vi.stubEnv("RESEND_API_KEY", "re_test_only");
    expect(env.emailProvider).toBe("resend");
    expect(env.canSendEmail).toBe(true);
  });

  it("can be kept off with EMAIL_PROVIDER=console, and isn't on with EMAIL_PROVIDER=resend but no key", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOUNGE_DEMO", "off");
    vi.stubEnv("EMAIL_PROVIDER", "console");
    vi.stubEnv("RESEND_API_KEY", "re_test_only");
    expect(env.emailProvider).toBe("console");
    expect(env.canSendEmail).toBe(false);
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(env.canSendEmail).toBe(false);
  });
});
