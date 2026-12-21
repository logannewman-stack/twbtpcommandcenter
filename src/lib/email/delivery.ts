// What became of an email after Resend accepted it. "Accepted" only means Resend took it; this asks
// Resend what happened next, so a bounced invitation is seen the same day and not three weeks later.
// No "server-only" here: the deploy script uses it too.
import type { Sql } from "postgres";

export type Delivery = "delivered" | "on_its_way" | "bounced" | "complained" | "failed";

/** Resend's last event for an email, folded into what Leah needs to know. */
export function deliveryFrom(lastEvent: string | null | undefined): Delivery {
  switch ((lastEvent ?? "").toLowerCase()) {
    case "delivered":
    case "opened":
    case "clicked":
      return "delivered";
    case "bounced":
    case "suppressed":
      return "bounced";
    case "complained":
      return "complained";
    case "failed":
    case "canceled":
      return "failed";
    default:
      return "on_its_way"; // sent, queued, scheduled, delivery_delayed
  }
}

/** A delivery that won't change anymore, so there is no need to ask again. */
export function isSettled(d: string | null | undefined): boolean {
  return d === "delivered" || d === "bounced" || d === "complained" || d === "failed";
}

/** Did this email not reach her? */
export function isTrouble(d: string | null | undefined): boolean {
  return d === "bounced" || d === "complained" || d === "failed";
}

export const DELIVERY_SETTING = "email_delivery";
export type DeliverySetting = { readable: boolean; at: string; reason?: string };

type Fetcher = (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<{ status: number; json: () => Promise<unknown> }>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Ask Resend about emails whose delivery isn't settled yet (newest first, invitations before the
 * rest) and write down what it says. Resend allows a couple of requests a second, so they go one
 * at a time. Returns how many were looked up, and whether this key is allowed to read at all
 * (a "sending only" key is not).
 */
export async function refreshDelivery(
  sql: Sql,
  apiKey: string | null | undefined,
  opts: { limit?: number; budgetMs?: number; gapMs?: number; fetcher?: Fetcher } = {},
): Promise<{ checked: number; readable: boolean; reason?: string }> {
  if (!apiKey) return { checked: 0, readable: false, reason: "no key" };
  const limit = opts.limit ?? 20;
  const gap = opts.gapMs ?? 550;
  const deadline = Date.now() + (opts.budgetMs ?? 20_000);
  const doFetch: Fetcher = opts.fetcher ?? ((url, init) => fetch(url, init));

  const rows = await sql<{ id: string; provider_id: string }[]>`
    select id, provider_id from email_log
    where provider_id is not null and error is null
      and ((delivery is null and sent_at > now() - interval '30 days')
        or (delivery = 'on_its_way' and sent_at > now() - interval '4 days'))
      and (delivery_checked_at is null or delivery_checked_at < now() - interval '90 seconds')
    order by (kind in ('invitation', 'course_invitation')) desc, sent_at desc
    limit ${limit}`;

  let checked = 0;
  for (const row of rows) {
    if (Date.now() > deadline) break;
    if (checked) await sleep(gap);
    let res: Awaited<ReturnType<Fetcher>>;
    try {
      res = await doFetch(`https://api.resend.com/emails/${encodeURIComponent(row.provider_id)}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      break; // Resend can't be reached just now; the next round tries again
    }
    if (res.status === 401 || res.status === 403) {
      const body = (await res.json().catch(() => ({}))) as { name?: string };
      const reason = body.name === "restricted_api_key" ? "sending only key" : `Resend said ${res.status}`;
      await remember(sql, { readable: false, at: new Date().toISOString(), reason });
      return { checked, readable: false, reason };
    }
    if (res.status === 429) break; // asked too fast; the next round picks up where this stopped
    if (res.status === 404) {
      // Resend no longer has it (or it was sent with another account's key): stop asking about this one.
      await sql`update email_log set delivery_checked_at = now() + interval '30 days' where id = ${row.id}`;
      checked++;
      continue;
    }
    if (res.status !== 200) break;
    const body = (await res.json().catch(() => ({}))) as { last_event?: string };
    await sql`update email_log set delivery = ${deliveryFrom(body.last_event)}, delivery_checked_at = now() where id = ${row.id}`;
    checked++;
  }
  if (checked) await remember(sql, { readable: true, at: new Date().toISOString() });
  return { checked, readable: true };
}

async function remember(sql: Sql, value: DeliverySetting) {
  await sql`
    insert into settings (key, value, updated_at) values (${DELIVERY_SETTING}, ${sql.json(value)}, now())
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
}

export type DeliveryCounts = { sent: number; delivered: number; onItsWay: number; notReached: number; neverLeft: number };

/** Every email of the last `days` days, by what became of it. Counts only. */
export async function deliveryCounts(sql: Sql, days = 30): Promise<DeliveryCounts> {
  const [c] = await sql<DeliveryCounts[]>`
    select
      count(*) filter (where error is null)::int as sent,
      count(*) filter (where error is null and delivery = 'delivered')::int as delivered,
      count(*) filter (where error is null and (delivery is null or delivery = 'on_its_way'))::int as "onItsWay",
      count(*) filter (where error is null and delivery in ('bounced', 'complained', 'failed'))::int as "notReached",
      count(*) filter (where error is not null)::int as "neverLeft"
    from email_log where sent_at > now() - make_interval(days => ${days})`;
  return c;
}

/** The counts as a sentence: "Of 10 emails in the last 30 days, all 10 reached the inbox." */
export function deliveryCountsLine(c: DeliveryCounts, days = 30): string {
  const all = c.sent + c.neverLeft;
  if (!all) return `No emails in the last ${days} days.`;
  const emails = (n: number) => `${n} ${n === 1 ? "email" : "emails"}`;
  if (c.delivered === all) return `Of ${emails(all)} in the last ${days} days, ${all === 1 ? "it" : `all ${all}`} reached the inbox.`;
  const bits = [`${c.delivered} reached the inbox`];
  if (c.onItsWay) bits.push(`${c.onItsWay} sent and not confirmed yet`);
  if (c.notReached) bits.push(`${c.notReached} came back`);
  if (c.neverLeft) bits.push(`${c.neverLeft} never left`);
  return `Of ${emails(all)} in the last ${days} days: ${bits.join(", ")}.`;
}

/** Whether the last look at Resend could read delivery at all (null until there has been one). */
export async function deliveryReadable(sql: Sql): Promise<DeliverySetting | null> {
  const rows = await sql<{ value: DeliverySetting }[]>`select value from settings where key = ${DELIVERY_SETTING}`;
  return rows[0]?.value ?? null;
}
