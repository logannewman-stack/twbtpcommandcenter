// Central place for configuration. Read lazily so scripts and tests can set values first.

export const BASE_PATH = "/lounge";

function read(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === "" ? undefined : v;
}

export const env = {
  get databaseUrl() {
    return read("DATABASE_URL") ?? "postgres://lounge:lounge@localhost:5432/owners_lounge";
  },
  get appUrl() {
    return (read("APP_URL") ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get appSecret() {
    const s = read("APP_SECRET");
    if (!s && process.env.NODE_ENV === "production") throw new Error("APP_SECRET is required in production");
    return s ?? "dev-only-secret-not-for-production";
  },
  get emailProvider(): "console" | "resend" {
    return read("EMAIL_PROVIDER") === "resend" ? "resend" : "console";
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
    return read("STORAGE_PROVIDER") === "supabase" ? "supabase" : "local";
  },
  get supabaseUrl() {
    return read("SUPABASE_URL")?.replace(/\/$/, "");
  },
  get supabaseServiceKey() {
    return read("SUPABASE_SERVICE_ROLE_KEY");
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
    if (process.env.NODE_ENV === "production") return undefined;
    return read("LOUNGE_TODAY");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
};

/** Absolute URL to a page inside the Lounge, e.g. url("/library") */
export function loungeUrl(path = "/"): string {
  return `${env.appUrl}${BASE_PATH}${path === "/" ? "" : path}`;
}
