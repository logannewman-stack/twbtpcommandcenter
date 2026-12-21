import { safeEqual } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { refreshDelivery } from "@/lib/email/delivery";
import { env } from "@/lib/env";
import { runFridaySummaries, runReplyAlerts, runSessionReminders } from "@/lib/jobs";
import { now } from "@/lib/time";

// Scheduled jobs. Vercel Cron calls /lounge/api/cron/hourly every hour (see vercel.json) and sends
// "Authorization: Bearer <CRON_SECRET>". Each job can also be run on its own by name.
export const dynamic = "force-dynamic";

const JOBS = {
  "friday-summary": () => runFridaySummaries(now()),
  "session-reminder": () => runSessionReminders(now()),
  "reply-alerts": () => runReplyAlerts(),
  // Ask Resend what became of recent emails, so a bounced invitation shows in People and invitations.
  "email-delivery": async () => (env.emailProvider === "resend" ? (await refreshDelivery(sql, env.resendApiKey, { limit: 40, budgetMs: 30_000 })).checked : 0),
} as const;

export async function GET(request: Request, { params }: { params: Promise<{ job: string }> }) {
  const secret = env.cronSecret;
  if (!secret) return new Response("Not configured", { status: 503 });
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });

  // The preview's sample women never get email, so there is nothing to run.
  if (env.demo) return Response.json({ ok: true, skipped: "preview" });
  const { job } = await params;
  const names = job === "hourly" ? (Object.keys(JOBS) as (keyof typeof JOBS)[]) : job in JOBS ? [job as keyof typeof JOBS] : [];
  if (!names.length) return new Response("Unknown job", { status: 404 });

  const results: Record<string, number | string> = {};
  for (const name of names) {
    try {
      results[name] = await JOBS[name]();
    } catch (err) {
      console.error(`[cron:${name}]`, err);
      results[name] = `failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return Response.json({ ok: true, results });
}
