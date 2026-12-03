import { sql } from "@/lib/db";
import { env } from "@/lib/env";

// A plain checklist of what the live site still needs, for whoever is setting it up.
// Open /lounge/api/status in a browser. It says only whether each piece is in place,
// never a secret, an address from the database, or anything about the women.
export const dynamic = "force-dynamic";

type Check = { name: string; ok: boolean; detail: string; optional?: boolean };

function within<T>(ms: number, p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

export async function GET() {
  const checks: Check[] = [];
  const hasDbUrl = Boolean(process.env.DATABASE_URL);

  let dbOk = false;
  if (!hasDbUrl && env.isProduction) {
    checks.push({ name: "Database", ok: false, detail: "DATABASE_URL is not set in Vercel." });
  } else {
    try {
      await within(8000, sql`select 1`);
      dbOk = true;
      checks.push({ name: "Database", ok: true, detail: "Connected." });
    } catch {
      checks.push({ name: "Database", ok: false, detail: "Set, but it can't be reached. Check the connection string (Supabase, Transaction pooler)." });
    }
  }

  if (dbOk) {
    try {
      const [{ months }] = await sql<{ months: number }[]>`select count(*)::int as months from months`;
      checks.push({
        name: "The year's program",
        ok: months === 12,
        detail: months === 12 ? "All twelve months are loaded." : "Not loaded yet. Redeploy in Vercel and it loads itself.",
      });
      const [{ admins }] = await sql<{ admins: number }[]>`select count(*)::int as admins from members where role = 'admin'`;
      checks.push({
        name: "Leah's account",
        ok: admins > 0,
        detail: admins > 0 ? "Ready." : "Set ADMIN_EMAIL in Vercel to Leah's sign in email, then redeploy.",
      });
    } catch {
      checks.push({ name: "The year's program", ok: false, detail: "The tables aren't set up yet. Redeploy in Vercel and they set themselves up." });
    }
  }

  const appUrlOk = !env.isProduction || !/localhost/.test(env.appUrl);
  checks.push({ name: "Site address", ok: appUrlOk, detail: appUrlOk ? `${env.appUrl}/lounge` : "Set APP_URL in Vercel (without /lounge)." });

  const secretOk = Boolean(process.env.APP_SECRET);
  checks.push({ name: "App secret", ok: secretOk, detail: secretOk ? "Set." : "Set APP_SECRET in Vercel to a long random string." });

  const emailOk = env.emailProvider === "resend" && Boolean(env.resendApiKey);
  checks.push({
    name: "Email",
    ok: emailOk || !env.isProduction,
    detail: emailOk
      ? "Sending through Resend."
      : env.isProduction
        ? "Not set up yet. Sign in links can't be sent. Set EMAIL_PROVIDER=resend and RESEND_API_KEY."
        : "Printed to the terminal (local preview).",
  });

  const storageOk = env.storageProvider === "supabase" && Boolean(env.supabaseUrl && env.supabaseServiceKey);
  checks.push({
    name: "Private files",
    ok: storageOk || !env.isProduction,
    detail: storageOk
      ? `Supabase bucket "${env.supabaseBucket}".`
      : env.isProduction
        ? "Not set up yet. Set STORAGE_PROVIDER=supabase, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
        : "Kept in .data on this computer (local preview).",
  });

  const cronOk = Boolean(env.cronSecret);
  checks.push({ name: "Weekly emails", ok: cronOk, detail: cronOk ? "Scheduled." : "Set CRON_SECRET in Vercel so the Friday summary and reminders can run." });

  checks.push({
    name: "Checkout to invitation",
    ok: Boolean(env.stripeWebhookSecret),
    optional: true,
    detail: env.stripeWebhookSecret ? "Connected." : "Not connected yet. Leah can add women by hand in Leah's Desk until it is.",
  });
  checks.push({
    name: "Capacity Assessment results",
    ok: Boolean(env.assessmentSecret),
    optional: true,
    detail: env.assessmentSecret ? "Connected." : "Not connected yet. Leah can upload Blueprints by hand meanwhile.",
  });

  const ready = checks.every((c) => c.ok || c.optional);
  const lines = [
    "The Owners' Lounge",
    ready ? "Ready. Leah can sign in." : "Not ready yet. Here's what's left:",
    "",
    ...checks.map((c) => `${c.ok ? "[ready]   " : c.optional ? "[later]   " : "[needed]  "}${c.name}: ${c.detail}`),
    "",
  ];
  return new Response(lines.join("\n"), {
    status: ready ? 200 : 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
