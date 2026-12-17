import "server-only";
import { sql } from "../db";
import { env } from "../env";
import { now } from "../time";

export type EmailKind =
  | "invitation"
  | "sign_in"
  | "friday_summary"
  | "session_reminder"
  | "reply_alert"
  | "buddy_message"
  | "blueprint_ready"
  | "private_message"
  | "password"
  | "course_invitation"
  | "course_ready"
  | "room";

export type OutgoingEmail = {
  to: string;
  memberId?: string | null;
  kind: EmailKind;
  subject: string;
  html: string;
  text: string;
  /** When set, the email is sent at most once for this key (safe for cron reruns). */
  dedupeKey?: string;
};

/** Addresses at domains reserved for examples and tests, like the sample women's @example.com. */
export function isReservedAddress(to: string): boolean {
  return /@(example\.(com|org|net)|[^@\s]+\.(test|invalid|example))$/i.test(to.trim());
}

/** Send one email and record it. Returns false when it was skipped as a duplicate or failed. */
export async function sendEmail(msg: OutgoingEmail): Promise<boolean> {
  // Sample women (and any test address) live at reserved domains that must never be emailed:
  // a send would only bounce and hurt how Leah's real emails are delivered.
  if (env.emailProvider === "resend" && isReservedAddress(msg.to)) return false;
  const inserted = await sql<{ id: string }[]>`
    insert into email_log (member_id, kind, to_email, subject, dedupe_key)
    values (${msg.memberId ?? null}, ${msg.kind}, ${msg.to}, ${msg.subject}, ${msg.dedupeKey ?? null})
    on conflict (dedupe_key) do nothing
    returning id`;
  if (!inserted.length) return false;
  const logId = inserted[0].id;
  // The preview shows an email as sent in Leah's Desk, but nothing leaves the site.
  if (env.demo) return true;

  try {
    if (env.emailProvider === "resend") {
      if (!env.resendApiKey) throw new Error("RESEND_API_KEY is not set");
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: env.emailFrom,
          to: [msg.to],
          ...(env.emailReplyTo ? { reply_to: env.emailReplyTo } : {}),
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) throw new Error(body.message ?? `Resend returned ${res.status}`);
      await sql`update email_log set provider_id = ${body.id ?? null} where id = ${logId}`;
    } else if (env.isProduction) {
      // Never print an email (it may hold a sign in link) into the live site's logs.
      throw new Error("Email is not set up yet: set RESEND_API_KEY in Vercel (the same key as the landing page).");
    } else {
      console.log(`\n[email:${msg.kind}] to ${msg.to}\nSubject: ${msg.subject}\n${msg.text}\n`);
    }
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[email:${msg.kind}] failed for ${msg.to}: ${message}`);
    // Free the dedupe key so the next run can try again.
    await sql`update email_log set error = ${message}, dedupe_key = null where id = ${logId}`;
    return false;
  }
}

export type EmailChoices = {
  friday_summary: boolean;
  session_reminder: boolean;
  replies: boolean;
  buddy: boolean;
  blueprint: boolean;
  quiet_until: Date | null;
};

export type OptionalEmail = "friday_summary" | "session_reminder" | "reply_alert" | "buddy_message" | "blueprint_ready";

/** Pure rule (tested): a quiet week pauses the summary and instant alerts; reminders and Blueprint news still send. */
export function allowsEmail(s: EmailChoices, kind: OptionalEmail, at: Date): boolean {
  const quiet = s.quiet_until !== null && s.quiet_until.getTime() > at.getTime();
  switch (kind) {
    case "friday_summary":
      return s.friday_summary && !quiet;
    case "reply_alert":
      return s.replies && !quiet;
    case "buddy_message":
      return s.buddy && !quiet;
    case "session_reminder":
      return s.session_reminder;
    case "blueprint_ready":
      return s.blueprint;
  }
}

/** Has she chosen to get this kind of email, and is she outside a quiet week? */
export async function wantsEmail(memberId: string, kind: OptionalEmail, at: Date = now()): Promise<boolean> {
  const rows = await sql<EmailChoices[]>`
    select friday_summary, session_reminder, replies, buddy, blueprint, quiet_until from notification_settings where member_id = ${memberId}`;
  const s = rows[0] ?? { friday_summary: true, session_reminder: true, replies: true, buddy: true, blueprint: true, quiet_until: null };
  return allowsEmail(s, kind, at);
}
