import "server-only";
import { sql } from "./db";
import { loungeUrl } from "./env";
import { sendEmail, wantsEmail } from "./email/send";
import { buddyMessageEmail, replyAlertEmail } from "./email/templates";
import { seasonOf } from "./program";
import { now, programMonth } from "./time";

/**
 * Tell a woman about replies to her posts: who replied and a link, never the words (Hold in My Heart
 * stays inside the Lounge). At most one email an hour; the hourly job picks up anything held back.
 */
export async function notifyReplies(authorId: string): Promise<boolean> {
  const pending = await sql<{ id: string; post_id: string; first_name: string; anonymous_author_reply: boolean }[]>`
    select r.id, r.post_id, m.first_name, false as anonymous_author_reply
    from replies r join posts p on p.id = r.post_id join members m on m.id = r.member_id
    where p.member_id = ${authorId} and r.member_id <> ${authorId} and r.alerted_at is null and not r.hidden and not p.hidden
    order by r.created_at`;
  if (!pending.length) return false;

  const [recent] = await sql`
    select 1 from email_log where member_id = ${authorId} and kind = 'reply_alert' and error is null and sent_at > now() - interval '1 hour' limit 1`;
  if (recent) return false;

  const ids = pending.map((p) => p.id);
  const [author] = await sql<{ email: string; first_name: string; status: string }[]>`select email, first_name, status from members where id = ${authorId}`;
  if (!author || author.status === "paused" || !(await wantsEmail(authorId, "reply_alert"))) {
    await sql`update replies set alerted_at = now() where id in ${sql(ids)}`;
    return false;
  }
  const postId = pending[pending.length - 1].post_id;
  const mail = replyAlertEmail({ firstName: author.first_name, names: pending.map((p) => p.first_name), postUrl: loungeUrl(`/table/post/${postId}`) });
  await sendEmail({ to: author.email, memberId: authorId, kind: "reply_alert", ...mail });
  await sql`update replies set alerted_at = now() where id in ${sql(ids)}`;
  return true;
}

export async function notifyAllPendingReplies(): Promise<number> {
  const authors = await sql<{ member_id: string }[]>`
    select distinct p.member_id from replies r join posts p on p.id = r.post_id
    where r.alerted_at is null and r.member_id <> p.member_id`;
  let sent = 0;
  for (const a of authors) if (await notifyReplies(a.member_id)) sent++;
  return sent;
}

/** A note from one woman to another (her Becoming Buddy, or a birthday note from Meet the Twenty). */
export async function deliverNote(fromId: string, toId: string, body: string): Promise<void> {
  await sql`insert into buddy_messages (from_member, to_member, body) values (${fromId}, ${toId}, ${body})`;
  const [from] = await sql<{ first_name: string; last_name: string }[]>`select first_name, last_name from members where id = ${fromId}`;
  const [to] = await sql<{ first_name: string; email: string; time_zone: string; status: string }[]>`select first_name, email, time_zone, status from members where id = ${toId}`;
  if (!to || to.status === "paused" || !(await wantsEmail(toId, "buddy_message"))) return;
  const season = seasonOf(programMonth(now(), to.time_zone));
  const [buddy] = await sql`
    select 1 from buddies a join buddies b on a.season = b.season and a.group_no = b.group_no
    where a.season = ${season} and a.member_id = ${fromId} and b.member_id = ${toId}`;
  const mail = buddyMessageEmail({ firstName: to.first_name, fromName: from.first_name, body, isBuddy: Boolean(buddy), fromId });
  await sendEmail({ to: to.email, memberId: toId, kind: "buddy_message", ...mail });
}
