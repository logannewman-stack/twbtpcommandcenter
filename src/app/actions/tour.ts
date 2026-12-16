"use server";

import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";

/** She finished the walkthrough or set it aside: don't open it by itself again. */
export async function markTourSeen(): Promise<void> {
  const me = await requireMember({ clients: true });
  await sql`update members set tour_seen_at = coalesce(tour_seen_at, now()) where id = ${me.id}`;
}
