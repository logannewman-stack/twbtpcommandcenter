"use server";

import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";

/** She went through the tour to its last stop: it is never offered by itself again. */
export async function tourTaken(): Promise<void> {
  const me = await requireMember({ clients: true });
  await sql`
    update members set tour_taken_at = coalesce(tour_taken_at, now()), tour_seen_at = coalesce(tour_seen_at, now())
    where id = ${me.id}`;
}

/** She said not now, or closed it before the end: the offer waits and comes back on a later visit. */
export async function tourLater(): Promise<void> {
  const me = await requireMember({ clients: true });
  await sql`
    update members set tour_asked_at = now(), tour_asks = tour_asks + 1, tour_seen_at = coalesce(tour_seen_at, now())
    where id = ${me.id} and tour_taken_at is null`;
}
