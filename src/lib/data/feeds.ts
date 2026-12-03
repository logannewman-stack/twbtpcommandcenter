import "server-only";
import { sql } from "../db";
import { env, loungeUrl } from "../env";
import { buildBookClubFeed, buildMainFeed, type FeedMonth } from "../ics";
import { getMonths, getSetting } from "./program-data";

async function memberByToken(token: string | null) {
  if (!token || !/^[0-9a-f]{48}$/.test(token)) return null;
  const rows = await sql<{ id: string; status: string }[]>`select id, status from members where calendar_token = ${token}`;
  const m = rows[0];
  return m && m.status !== "paused" ? m : null;
}

async function feedMonths(): Promise<FeedMonth[]> {
  const months = await getMonths();
  const fallback = await getSetting<string>("default_join_link", "");
  return months.map((m) => ({ ...m, join_link: m.join_link || fallback || null }));
}

function ics(body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="the-owners-lounge.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}

export async function mainFeedResponse(token: string | null): Promise<Response> {
  const m = await memberByToken(token);
  if (!m) return new Response("Not found", { status: 404 });
  // The first time her calendar app fetches the feed, her "add the year" step is done.
  await sql`update members set calendar_fetched_at = now() where id = ${m.id} and calendar_fetched_at is null`;
  return ics(buildMainFeed(await feedMonths(), { loungeUrl: loungeUrl("/").replace(/\/$/, ""), assessmentUrl: `${env.appUrl}/assessment` }));
}

export async function bookClubFeedResponse(token: string | null): Promise<Response> {
  const m = await memberByToken(token);
  if (!m) return new Response("Not found", { status: 404 });
  // Her most recent "Count me in" choice turns the whole Book Club feed on or off.
  const [latest] = await sql<{ opted_in: boolean }[]>`
    select opted_in from book_club where member_id = ${m.id} order by month desc limit 1`;
  return ics(buildBookClubFeed(await feedMonths(), { loungeUrl: loungeUrl("/").replace(/\/$/, ""), optedIn: latest?.opted_in ?? false }));
}
