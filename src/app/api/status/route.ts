import { sql } from "@/lib/db";
import { env } from "@/lib/env";
import { deliveryCounts, deliveryCountsLine, deliveryReadable } from "@/lib/email/delivery";
import { sampleWomenCount } from "@/lib/sample-women";
import { apartPairs, checkPeople, doublesLine, invitationLine, peopleRows } from "@/lib/setup/people-check";
import { MEMBER_LIST_SETTING, type MemberListImport } from "@/lib/setup/people-import";

// A plain checklist of what the live site still needs, for whoever is setting it up.
// Open /lounge/api/status in a browser. It says only whether each piece is in place,
// never a secret, an email address, or anything about the women.
export const dynamic = "force-dynamic";

type Check = { name: string; ok: boolean; detail: string; later?: boolean; look?: boolean };

function within<T>(ms: number, p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

export async function GET() {
  const look: Check[] = [];
  const invite: Check[] = [];
  const live = env.isProduction;
  const demo = env.demo;

  // To sign in and look around ---------------------------------------------------------------
  let dbOk = false;
  let samples = 0;
  if (!env.hasDatabase && live && !demo) {
    look.push({ name: "Database", ok: false, detail: "Not connected. In Vercel, Storage, connect a Supabase database to this project." });
  } else {
    try {
      await within(8000, sql`select 1`);
      dbOk = true;
      look.push({
        name: "Database",
        ok: true,
        detail: demo ? "Preview mode: a database built into the site, holding twenty sample women. It starts fresh now and then." : "Connected.",
      });
    } catch {
      look.push({ name: "Database", ok: false, detail: "Connected in Vercel, but it can't be reached. Check the connection string." });
    }
  }

  if (dbOk) {
    try {
      const [{ months }] = await sql<{ months: number }[]>`select count(*)::int as months from months`;
      look.push({
        name: "The year's program",
        ok: months === 12,
        detail: months === 12 ? "All twelve months are loaded." : "Not loaded yet. Redeploy in Vercel and it loads itself.",
      });
      const [{ admins, team }] = await sql<{ admins: number; team: number }[]>`
        select count(*) filter (where not team)::int as admins, count(*) filter (where team and status <> 'paused')::int as team
        from members where role = 'admin'`;
      look.push({
        name: "Leah and her team",
        ok: admins > 0,
        detail:
          admins > 0
            ? `${admins} ${admins === 1 ? "account sees" : "accounts see"} everything${team ? `, and ${team} ${team === 1 ? "person is" : "people are"} on the team` : ""}.`
            : "Set ADMIN_EMAIL in Vercel, then redeploy.",
      });
      samples = await sampleWomenCount(sql);
    } catch {
      look.push({ name: "The year's program", ok: false, detail: "The tables aren't set up yet. Redeploy in Vercel and they set themselves up." });
    }
  }

  const secretOk = env.hasAppSecret || !live || demo;
  look.push({ name: "App secret", ok: secretOk, detail: secretOk ? "Set." : "Set APP_SECRET in Vercel, or connect Supabase." });

  const emailOk = env.emailProvider === "resend" && Boolean(env.resendApiKey);
  const pass = Boolean(env.previewPass);
  look.push({
    name: "A way to sign in",
    ok: emailOk || pass || !live || demo,
    detail: demo
      ? "None needed in the preview: anyone with the link comes straight in."
      : emailOk
        ? "Invitations and password links go out by email."
        : pass
          ? "Preview pass is on: Leah and her team sign in at /lounge/auth/pass."
          : live
            ? "Set PREVIEW_PASS in Vercel to look around now, or set up email."
            : "Password links appear on screen (local preview).",
  });
  look.push({ name: "Site address", ok: true, detail: `${env.appUrl}/lounge` });

  // Before inviting the women ------------------------------------------------------------------
  if (demo) {
    invite.push({
      name: "Real database",
      ok: false,
      detail: "Connect Supabase in Vercel, Storage, then redeploy. The preview turns itself off and sign in turns on.",
    });
  }
  const lastEmail = emailOk && dbOk && !demo ? await lastEmailNote() : null;
  invite.push({
    name: "Email",
    ok: (emailOk && !lastEmail?.failed) || !live,
    detail: emailOk
      ? `Sending through Resend.${lastEmail ? ` ${lastEmail.note}` : ""}`
      : live
        ? "Set RESEND_API_KEY in Vercel: the same key as the landing page (project leahlanding1). Until then, use Copy join link in People and invitations."
        : "Printed to the terminal (local preview).",
  });
  // Where the invitations stand, and anyone in twice: counts only.
  if (dbOk && !demo) {
    try {
      const check = checkPeople(await peopleRows(sql), await apartPairs(sql));
      const inv = invitationLine(check);
      invite.push({ name: "Invitations", ok: inv.ok, later: !inv.ok, look: !inv.ok, detail: inv.detail });
      const dbl = doublesLine(check);
      invite.push({ name: "Anyone in twice", ok: dbl.ok, later: !dbl.ok, look: !dbl.ok, detail: dbl.detail });
      const readable = emailOk ? await deliveryReadable(sql) : null;
      if (readable?.readable) {
        const counts = await deliveryCounts(sql);
        invite.push({ name: "Email delivery", ok: counts.notReached + counts.neverLeft === 0, later: true, look: true, detail: deliveryCountsLine(counts) });
      }
      if (readable && !readable.readable) {
        invite.push({
          name: "Delivery tracking",
          ok: false,
          later: true,
          detail:
            "Resend takes every email, but the key in Vercel can only send, so the Lounge can't see which were delivered or bounced. To turn that on: in Resend, API Keys, make a key with Full access and put it in RESEND_API_KEY in Vercel.",
        });
      }
    } catch {
      invite.push({ name: "Invitations", ok: true, later: true, detail: "Couldn't be counted just now." });
    }
  }
  const storageOk = env.storageProvider === "supabase" && Boolean(env.supabaseUrl && env.supabaseServiceKey);
  invite.push({
    name: "Private files",
    ok: storageOk || !live,
    detail: storageOk ? `Supabase bucket "${env.supabaseBucket}".` : live ? "Connect Supabase in Vercel, Storage. Blueprints and photos need it." : "Kept in .data on this computer (local preview).",
  });
  invite.push({
    name: "Weekly emails",
    ok: Boolean(env.cronSecret),
    detail: env.cronSecret ? "Scheduled." : "Set CRON_SECRET in Vercel so the Friday summary and reminders run.",
  });
  if (dbOk && !demo) {
    invite.push({
      name: "Sample women",
      ok: samples === 0 || !live,
      detail: samples === 0 ? "None in the Lounge." : `${samples} are still in the Lounge. Remove them in Leah's Desk before inviting anyone.`,
    });
  }
  if (dbOk && !demo) {
    // Counts only: never a name or an address.
    const [row] = await sql<{ value: MemberListImport }[]>`select value from settings where key = ${MEMBER_LIST_SETTING}`.catch(() => []);
    const listSet = Boolean(process.env.MEMBER_LIST?.trim());
    if (row || listSet) {
      const r = row?.value;
      const women = (n: number) => (n === 1 ? "1 woman" : `${n} women`);
      invite.push({
        name: "Member list",
        ok: true,
        detail: r
          ? `${women(r.added)} came in from it${r.already ? `, ${women(r.already)} were already here` : ""}${r.held ? `, ${r.held} held back until they're in` : ""}${r.twins ? `, ${r.twins} left out because they look like someone already here` : ""}. Nobody was emailed: send each invitation in People and invitations when Leah is ready.`
          : "Comes in with the next deploy.",
      });
    }
  }
  if (dbOk && !demo) {
    // The Library's PDFs: how many items have one, and the titles still waiting.
    const items = await sql<{ title: string; has: boolean }[]>`
      select title, (file_path is not null or link_url is not null) as has from library_items where not hidden order by sort, title`.catch(() => []);
    if (items.length) {
      const waiting = items.filter((i) => !i.has).map((i) => i.title);
      invite.push({
        name: "Library",
        ok: waiting.length === 0,
        later: true,
        detail: waiting.length
          ? `${items.length - waiting.length} of ${items.length} have their PDF. Still to add in Leah's Desk, Library: ${waiting.join(", ")}.`
          : `All ${items.length} have their PDF or link.`,
      });
    }
  }
  if (dbOk && !demo) {
    // This Week from Leah: how many weeks are written, never a word of them.
    const [notes] = await sql<{ weeks: number; first: string | null; last: string | null; edited: number }[]>`
      select count(*)::int as weeks, to_char(min(week_of), 'FMMonth FMDD') as first, to_char(max(week_of), 'FMMonth FMDD') as last,
             count(*) filter (where edited_at is not null)::int as edited
      from weekly_questions where coalesce(trim(note), '') <> ''`.catch(() => []);
    if (notes) {
      invite.push({
        name: "This Week from Leah",
        ok: notes.weeks > 0,
        later: true,
        detail: notes.weeks
          ? `${notes.weeks} ${notes.weeks === 1 ? "week has" : "weeks have"} a note, ${notes.first} through ${notes.last}${notes.edited ? `, ${notes.edited} changed by hand in Leah's Desk` : ""}. Each arrives Monday at 6 a.m. in her own time zone.`
          : "No weekly notes yet. Set WEEKLY_NOTES in Vercel and redeploy, or write them in Leah's Desk.",
      });
    }
  }
  if (pass) invite.push({ name: "Preview pass", ok: !live, detail: "Still on. Delete PREVIEW_PASS in Vercel once email works." });
  invite.push({
    name: "Own address",
    ok: !/vercel\.app/.test(env.appUrl),
    later: true,
    detail: /vercel\.app/.test(env.appUrl) ? "Not yet on thewomanbehindthepractice.com/lounge (see README, Before inviting the women)." : "Set.",
  });
  invite.push({
    name: "Checkout to invitation",
    ok: Boolean(env.stripeWebhookSecret),
    later: true,
    detail: env.stripeWebhookSecret ? "Connected." : "Not connected yet. Leah can add women by hand in Leah's Desk until it is.",
  });
  invite.push({
    name: "Capacity Assessment results",
    ok: Boolean(env.assessmentSecret),
    later: true,
    detail: env.assessmentSecret ? "Connected." : "Not connected yet. Leah can upload Blueprints by hand meanwhile.",
  });

  const canLook = look.every((c) => c.ok);
  const canInvite = canLook && invite.every((c) => c.ok || c.later);
  const line = (c: Check) => `${c.ok ? "[ready]   " : c.look ? "[look]    " : c.later ? "[later]   " : "[needed]  "}${c.name}: ${c.detail}`;
  const text = [
    "The Owners' Lounge",
    demo
      ? "Preview mode: anyone with the link can look around, with sample women and no sign in."
      : canInvite
        ? "Ready. The women can be invited."
        : canLook
          ? "Ready to look around. A few things are left before inviting the women."
          : "Not ready to look around yet. Here's what's left:",
    "",
    "To sign in and look around",
    ...look.map(line),
    "",
    "Before inviting the women",
    ...invite.map(line),
    "",
  ].join("\n");
  return new Response(text, {
    status: canLook ? 200 : 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const EMAIL_KINDS: Record<string, string> = {
  invitation: "an invitation",
  course_invitation: "a course invitation",
  password: "a password link",
  sign_in: "a sign in link",
};

function ago(when: Date): string {
  const minutes = Math.max(0, Math.round((Date.now() - when.getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/**
 * Whether the last email actually left, so a missing invitation can be told apart from one that
 * went to spam. Resend's own reason is shown when it refused one, with any address taken out.
 */
async function lastEmailNote(): Promise<{ note: string; failed: boolean } | null> {
  const [row] = await sql<{ kind: string; sent_at: Date; provider_id: string | null; error: string | null }[]>`
    select kind, sent_at, provider_id, error from email_log order by sent_at desc limit 1`.catch(() => []);
  if (!row) return { note: "Nothing has been sent yet.", failed: false };
  const what = EMAIL_KINDS[row.kind] ?? "an email";
  if (row.error) {
    const reason = row.error.replace(/\S+@\S+/g, "[an address]").slice(0, 200);
    return { note: `The last one, ${what} ${ago(row.sent_at)}, did not go out. Resend said: ${reason}`, failed: true };
  }
  return { note: `The last one, ${what} ${ago(row.sent_at)}, was accepted by Resend.`, failed: false };
}
