// Central place for configuration. Read lazily so scripts and tests can set values first.
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { connection, databaseUrlFromEnv, readSetting } from "./db-config";

export const BASE_PATH = "/lounge";

/** The day the preview shows, unless LOUNGE_TODAY says otherwise: a full month into the year. */
export const PREVIEW_TODAY = "2027-02-10";

declare global {
  var __loungePreviewSecret: string | undefined;
}

export type TeamAdmin = { email: string; firstName: string; lastName: string };

/**
 * ADMIN_EMAIL is Leah's sign in email, optionally followed by more people who see everything,
 * separated by commas: `leah@example.com, Logan Newman <logan@example.com>`.
 * The first is Leah. Anyone else is named as written, or from the start of their email.
 */
export function parseAdminEmails(value: string | undefined, opts: { firstIsLeah?: boolean } = {}): TeamAdmin[] {
  const firstIsLeah = opts.firstIsLeah ?? true;
  const out: TeamAdmin[] = [];
  for (const [i, raw] of (value ?? "").split(",").entries()) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
    const email = (m ? m[2] : part).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
    let [firstName, ...rest] = (m?.[1] ?? "").trim().split(/\s+/).filter(Boolean);
    let lastName = rest.join(" ");
    if (!firstName) {
      if (firstIsLeah && out.length === 0 && i === 0) [firstName, lastName] = ["Leah", "Roling"];
      else {
        const word = email.split("@")[0].split(/[^a-z]+/i)[0] || "Team";
        [firstName, lastName] = [word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(), ""];
      }
    }
    if (!out.some((a) => a.email === email)) out.push({ email, firstName, lastName });
  }
  return out;
}

function previewSecret(): string {
  try {
    const saved = readFileSync(path.join(process.cwd(), ".preview", "secret"), "utf8").trim();
    if (saved.length >= 32) return saved;
  } catch {
    // no build time secret: fine for local work
  }
  return randomBytes(32).toString("hex");
}

function read(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === "" ? undefined : v;
}

export const env = {
  /**
   * Preview mode: the Lounge opens to anyone, with no sign in, showing sample women from a
   * database built into the site. It is on while no database is connected on the live site,
   * and turns off by itself once one is. LOUNGE_DEMO=on or off overrides it.
   */
  get demo() {
    const set = read("LOUNGE_DEMO");
    if (set === "on" || set === "off") return set === "on";
    return process.env.NODE_ENV === "production" && !this.hasDatabase;
  },
  /** The cleaned connection string and whether to encrypt (see db-config.ts). */
  get database() {
    return connection();
  },
  get hasDatabase() {
    return Boolean(databaseUrlFromEnv());
  },
  get appUrl() {
    // On Vercel, the project's own address is known without being set.
    const vercel = read("VERCEL_PROJECT_PRODUCTION_URL");
    return (read("APP_URL") ?? (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
  },
  get appSecret() {
    const s = read("APP_SECRET");
    if (s) return s;
    // With Supabase connected, a secret of our own is derived from its service key, so there is one
    // less value to set. Setting APP_SECRET always wins.
    const service = this.supabaseServiceKey;
    if (service) return createHmac("sha256", service).update("owners-lounge app secret").digest("hex");
    // The preview holds only sample women. Its secret is made at build time (scripts/preview-snapshot.ts)
    // so every server of one deploy shares it, or else made fresh for this server.
    if (this.demo) return (globalThis.__loungePreviewSecret ??= previewSecret());
    if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET is required in production");
    return "dev-only-secret-not-for-production";
  },
  get hasAppSecret() {
    return Boolean(read("APP_SECRET") || this.supabaseServiceKey);
  },
  /** Leah first, then anyone else who sees everything. */
  get admins(): TeamAdmin[] {
    return parseAdminEmails(read("ADMIN_EMAIL"));
  },
  /**
   * TEAM_EMAIL: people who help Leah run the Lounge (same format as ADMIN_EMAIL). They see Leah's
   * Desk, Courses and People, but not the private lines, notes shared with Leah, or anonymous names.
   * Someone in both lists is on the team.
   */
  get team(): TeamAdmin[] {
    return parseAdminEmails(read("TEAM_EMAIL"), { firstIsLeah: false });
  },
  /**
   * A shared password for signing in at /lounge/auth/pass without email, for the people in
   * ADMIN_EMAIL only. Meant for looking around before email is set up. Ignored unless it is long.
   */
  get previewPass(): string | undefined {
    const p = read("PREVIEW_PASS");
    return p && p.length >= 24 ? p : undefined;
  },
  /** Whether email can actually go out: on the live site that needs Resend (the preview only pretends). */
  get canSendEmail(): boolean {
    return this.demo || (this.emailProvider === "resend" && Boolean(this.resendApiKey)) || !this.isProduction;
  },
  /**
   * Resend's key alone turns email on (it is the same key the landing page uses). EMAIL_PROVIDER=console
   * keeps email off even with a key; EMAIL_PROVIDER=resend is optional.
   */
  get emailProvider(): "console" | "resend" {
    const set = read("EMAIL_PROVIDER");
    if (set === "console") return "console";
    return set === "resend" || this.resendApiKey ? "resend" : "console";
  },
  get resendApiKey() {
    return read("RESEND_API_KEY");
  },
  get emailFrom() {
    return read("EMAIL_FROM") ?? "Leah Roling <leah@thewomanbehindthepractice.com>";
  },
  get emailReplyTo() {
    return read("EMAIL_REPLY_TO");
  },
  get storageProvider(): "local" | "supabase" {
    if (this.demo) return "local";
    const set = read("STORAGE_PROVIDER");
    if (set) return set === "supabase" ? "supabase" : "local";
    // Connected Supabase from Vercel's Storage tab: use its storage too.
    return this.supabaseUrl && this.supabaseServiceKey ? "supabase" : "local";
  },
  get supabaseUrl() {
    return (read("SUPABASE_URL") ?? read("NEXT_PUBLIC_SUPABASE_URL") ?? readSetting("SUPABASE_URL"))?.replace(/\/$/, "");
  },
  get supabaseServiceKey() {
    return read("SUPABASE_SERVICE_ROLE_KEY") ?? read("SUPABASE_SECRET_KEY") ?? readSetting("SUPABASE_SERVICE_ROLE_KEY") ?? readSetting("SUPABASE_SECRET_KEY");
  },
  get supabaseBucket() {
    return read("SUPABASE_BUCKET") ?? "lounge-private";
  },
  get stripeWebhookSecret() {
    return read("STRIPE_WEBHOOK_SECRET");
  },
  get assessmentSecret() {
    return read("ASSESSMENT_WEBHOOK_SECRET");
  },
  get cronSecret() {
    return read("CRON_SECRET");
  },
  get todayOverride() {
    if (this.demo) return read("LOUNGE_TODAY") ?? PREVIEW_TODAY;
    if (process.env.NODE_ENV === "production") return undefined;
    return read("LOUNGE_TODAY");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
};

/** Leah's own site, where the Capacity Assessment lives, whatever the Lounge's own address is. */
export const LANDING_URL = "https://www.thewomanbehindthepractice.com";

/** The Personal Capacity Assessment on Leah's site (its results come back to /lounge/api/assessment). */
export function assessmentUrl(): string {
  return `${LANDING_URL}/assessment`;
}

/** Absolute URL to a page inside the Lounge, e.g. url("/library") */
export function loungeUrl(path = "/"): string {
  return `${env.appUrl}${BASE_PATH}${path === "/" ? "" : path}`;
}
