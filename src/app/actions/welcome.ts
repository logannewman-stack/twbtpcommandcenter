"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember, requireWriter } from "@/lib/auth";
import { sql } from "@/lib/db";
import { nextMondayStart, now, programMonth } from "@/lib/time";

export async function chooseOneThing(choice: string) {
  const me = await requireWriter();
  const c = z.enum(["strong15", "joy", "book", "huddle"]).parse(choice);
  const month = programMonth(now(), me.time_zone);
  await sql`
    insert into one_things (member_id, month, choice) values (${me.id}, ${month}, ${c})
    on conflict (member_id, month) do update set choice = excluded.choice, updated_at = now()`;
  revalidatePath("/");
}

export async function setQuietWeek(on: boolean) {
  const me = await requireMember();
  const until = on ? nextMondayStart(now(), me.time_zone) : null;
  await sql`
    insert into notification_settings (member_id, quiet_until) values (${me.id}, ${until})
    on conflict (member_id) do update set quiet_until = excluded.quiet_until, updated_at = now()`;
  revalidatePath("/");
  revalidatePath("/me");
}

export async function dismissGuide() {
  const me = await requireMember();
  await sql`update members set guide_dismissed = true where id = ${me.id}`;
  revalidatePath("/");
}

export async function setRetakeReminder(on: boolean) {
  const me = await requireMember();
  await sql`update members set retake_reminder = ${on} where id = ${me.id}`;
  revalidatePath("/blueprint");
}
