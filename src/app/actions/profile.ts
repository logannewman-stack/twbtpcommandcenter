"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember, requireWriter } from "@/lib/auth";
import { sql } from "@/lib/db";
import { saveAvatar } from "@/lib/images";
import { CANDIES, ENNEAGRAM, LOVE_LANGUAGES, WHY_DENTISTRY_THEMES } from "@/lib/program";
import { STATE_NAMES } from "@/lib/meet";
import { deleteFile } from "@/lib/storage";
import { US_TIME_ZONES } from "@/lib/time";

export type FormState = { ok?: boolean; error?: string };

const text = (max = 300) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .catch(null);
const int = (min: number, max: number) =>
  z
    .union([z.literal(""), z.coerce.number().int().min(min).max(max)])
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .catch(null);
const oneOf = (list: readonly string[]) =>
  z
    .string()
    .transform((v) => (list.includes(v) ? v : null))
    .nullable()
    .catch(null);

const Profile = z.object({
  city: text(80),
  state: oneOf(Object.keys(STATE_NAMES)),
  practice: text(120),
  birthday_month: int(1, 12),
  birthday_day: int(1, 31),
  birthday_year: int(1930, 2010),
  years_in_dentistry: int(0, 70),
  kids_count: int(0, 20),
  kids_names: text(300),
  pets: text(300),
  candy: oneOf(CANDIES),
  favorite_color: text(40),
  favorite_movie: text(120),
  coffee_order: text(120),
  song: text(120),
  perfect_saturday: text(600),
  vacation_spot: text(120),
  surprising_fact: text(600),
  enneagram: oneOf(ENNEAGRAM),
  human_design: text(80),
  love_language: oneOf(LOVE_LANGUAGES),
  recharge: text(600),
  why_dentistry: text(2000),
  hardest_part: text(2000),
  ask_me_about: text(200),
  book_that_changed: text(200),
  best_advice: text(600),
  hope_this_year: text(1000),
});

export async function saveProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireWriter();
  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  const p = Profile.parse(raw);
  const themes = form.getAll("why_dentistry_themes").map(String).filter((t) => WHY_DENTISTRY_THEMES.includes(t));
  const anonymous = form.get("hardest_part_anonymous") === "on";
  await sql`
    insert into profiles ${sql({ member_id: me.id, ...p, why_dentistry_themes: themes, hardest_part_anonymous: anonymous, updated_at: new Date() })}
    on conflict (member_id) do update set
      city = excluded.city, state = excluded.state, practice = excluded.practice,
      birthday_month = excluded.birthday_month, birthday_day = excluded.birthday_day, birthday_year = excluded.birthday_year,
      years_in_dentistry = excluded.years_in_dentistry, kids_count = excluded.kids_count, kids_names = excluded.kids_names,
      pets = excluded.pets, candy = excluded.candy, favorite_color = excluded.favorite_color, favorite_movie = excluded.favorite_movie,
      coffee_order = excluded.coffee_order, song = excluded.song, perfect_saturday = excluded.perfect_saturday,
      vacation_spot = excluded.vacation_spot, surprising_fact = excluded.surprising_fact, enneagram = excluded.enneagram,
      human_design = excluded.human_design, love_language = excluded.love_language, recharge = excluded.recharge,
      why_dentistry = excluded.why_dentistry, why_dentistry_themes = excluded.why_dentistry_themes,
      hardest_part = excluded.hardest_part, hardest_part_anonymous = excluded.hardest_part_anonymous,
      ask_me_about = excluded.ask_me_about, book_that_changed = excluded.book_that_changed,
      best_advice = excluded.best_advice, hope_this_year = excluded.hope_this_year, updated_at = now()`;
  revalidatePath("/me");
  revalidatePath("/meet");
  return { ok: true };
}

export async function saveSettings(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireMember();
  const on = (k: string) => form.get(k) === "on";
  const tz = String(form.get("time_zone") ?? "");
  const zone = US_TIME_ZONES.some((z) => z.tz === tz) ? tz : me.time_zone;
  await sql`update members set time_zone = ${zone} where id = ${me.id}`;
  await sql`
    insert into notification_settings (member_id, friday_summary, session_reminder, replies, buddy, blueprint)
    values (${me.id}, ${on("friday_summary")}, ${on("session_reminder")}, ${on("replies")}, ${on("buddy")}, ${on("blueprint")})
    on conflict (member_id) do update set friday_summary = excluded.friday_summary, session_reminder = excluded.session_reminder,
      replies = excluded.replies, buddy = excluded.buddy, blueprint = excluded.blueprint, updated_at = now()`;

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const confirm = String(form.get("email_confirm") ?? "").trim().toLowerCase();
  if (email && email !== me.email.toLowerCase()) {
    if (!z.string().email().safeParse(email).success) return { error: "Please check that email address." };
    if (email !== confirm) return { error: "The two email addresses don't match yet." };
    const taken = await sql`select 1 from members where lower(email) = ${email} and id <> ${me.id}`;
    if (taken.length) return { error: "That email is already in use here. Leah can help sort it out." };
    await sql`update members set email = ${email} where id = ${me.id}`;
  }
  revalidatePath("/me");
  revalidatePath("/");
  return { ok: true };
}

export async function uploadPhoto(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireMember();
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Please choose a photo." };
  try {
    const key = await saveAvatar(file, me.id);
    await deleteFile(me.photo_path);
    await sql`update members set photo_path = ${key} where id = ${me.id}`;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "We couldn't save that photo." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removePhoto() {
  const me = await requireMember();
  await deleteFile(me.photo_path);
  await sql`update members set photo_path = null where id = ${me.id}`;
  revalidatePath("/", "layout");
}
