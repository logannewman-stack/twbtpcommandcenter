import "server-only";
import { sql } from "../db";
import type { MonthRow } from "../types";

export async function getMonths(): Promise<MonthRow[]> {
  return sql<MonthRow[]>`select * from months order by month`;
}

export async function getMonth(month: number): Promise<MonthRow | null> {
  const rows = await sql<MonthRow[]>`select * from months where month = ${month}`;
  return rows[0] ?? null;
}

export async function getSetting<T = string>(key: string, fallback: T): Promise<T> {
  const rows = await sql<{ value: T }[]>`select value from settings where key = ${key}`;
  return rows.length ? rows[0].value : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await sql`
    insert into settings (key, value, updated_at) values (${key}, ${sql.json(value as never)}, now())
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
}

/** The month's own link, or the recurring link Leah set in Leah's Desk. */
export async function joinLinkFor(m: Pick<MonthRow, "join_link">): Promise<string | null> {
  if (m.join_link) return m.join_link;
  const fallback = await getSetting<string>("default_join_link", "");
  return fallback || null;
}

/**
 * The question for the week that starts on `mondayIso`, or the most recent one before it. Never one
 * from a week still to come: before the first week arrives there is no question yet.
 */
export async function questionForWeek(mondayIso: string): Promise<string | null> {
  const rows = await sql<{ body: string }[]>`
    select body from weekly_questions where week_of <= ${mondayIso} and coalesce(trim(body), '') <> '' order by week_of desc limit 1`;
  return rows[0]?.body ?? null;
}

/** The next session that hasn't finished yet. */
export async function nextSession(at: Date): Promise<MonthRow | null> {
  const rows = await sql<MonthRow[]>`
    select * from months where session_at + (session_minutes || ' minutes')::interval > ${at}
    order by session_at limit 1`;
  return rows[0] ?? null;
}
