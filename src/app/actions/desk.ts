"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { pairKind } from "@/lib/setup/people-check";
import { isLeah, requireAdmin } from "@/lib/auth";
import { makeBuddyGroups } from "@/lib/buddies";
import { randomToken } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { setSetting } from "@/lib/data/program-data";
import { createMember, getMember, sendInvitation } from "@/lib/data/members";
import { sendEmail, wantsEmail } from "@/lib/email/send";
import { blueprintReadyEmail } from "@/lib/email/templates";
import { CAPACITY_KEYS, LIBRARY_GROUPS } from "@/lib/program";
import { deleteFile, putFile } from "@/lib/storage";
import { mondayOf, now, weekOf, zonedToUtc } from "@/lib/time";
import { env } from "@/lib/env";
import { fillSampleWomen, realWomenCount, removeSampleWomen } from "@/lib/sample-women";

export type DeskState = { ok?: boolean; error?: string; message?: string };

const MAX_PDF = 40 * 1024 * 1024;

function revalidateAll() {
  revalidatePath("/", "layout");
}

async function readPdf(file: FormDataEntryValue | null): Promise<Buffer | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_PDF) throw new Error("That file is over 40 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("Please choose a PDF.");
  return buf;
}

// Blueprints ------------------------------------------------------------------------------------

export async function uploadBlueprint(_prev: DeskState, form: FormData): Promise<DeskState> {
  const me = await requireAdmin();
  const member = await getMember(String(form.get("member_id") ?? ""));
  if (!member) return { error: "Choose the woman this Blueprint is for." };
  // Her own, or one of the women's. Leah's own lands on her My Blueprint page, with no email.
  const own = member.id === me.id && isLeah(me);
  if (member.role !== "member" && !own) return { error: "Choose the woman this Blueprint is for." };

  let pdf: Buffer | null;
  try {
    pdf = await readPdf(form.get("pdf"));
  } catch (e) {
    return { error: (e as Error).message };
  }
  const [existing] = await sql<{ pdf_path: string | null }[]>`select pdf_path from blueprints where member_id = ${member.id}`;
  let pdfPath = existing?.pdf_path ?? null;
  if (pdf) {
    pdfPath = await putFile(`blueprints/${member.id}/${randomToken(8)}.pdf`, pdf, "application/pdf");
    if (existing?.pdf_path) await deleteFile(existing.pdf_path);
  }

  const statement = z.string().trim().max(600).parse(form.get("statement") ?? "");
  const tn = String(form.get("true_north") ?? "");
  const trueNorth = CAPACITY_KEYS.includes(tn as never) ? tn : null;
  const tnLine = z.string().trim().max(200).parse(form.get("true_north_line") ?? "");
  const word = z.string().trim().max(30).parse(form.get("word") ?? "");

  await sql`
    insert into blueprints (member_id, pdf_path, statement, true_north, true_north_line, word, uploaded_at)
    values (${member.id}, ${pdfPath}, ${statement || null}, ${trueNorth}, ${tnLine || null}, ${word || null}, ${pdf ? new Date() : null})
    on conflict (member_id) do update set
      pdf_path = excluded.pdf_path,
      statement = coalesce(excluded.statement, blueprints.statement),
      true_north = coalesce(excluded.true_north, blueprints.true_north),
      true_north_line = coalesce(excluded.true_north_line, blueprints.true_north_line),
      word = coalesce(excluded.word, blueprints.word),
      uploaded_at = coalesce(excluded.uploaded_at, blueprints.uploaded_at),
      updated_at = now()`;

  // Scores: only saved when Leah sets them and they differ from what the assessment gave.
  const score = (k: string) => {
    const n = Number(form.get(`score_${k}`));
    return Number.isInteger(n) && n >= 5 && n <= 25 ? n : null;
  };
  const scores = Object.fromEntries(CAPACITY_KEYS.map((k) => [k, score(k)])) as Record<string, number | null>;
  if (CAPACITY_KEYS.every((k) => scores[k] !== null)) {
    const [latest] = await sql<Record<string, number>[]>`
      select energy, emotional, decision, leadership, relationship from assessments where member_id = ${member.id} order by taken_at desc limit 1`;
    const changed = !latest || CAPACITY_KEYS.some((k) => latest[k] !== scores[k]);
    if (changed) {
      await sql`
        insert into assessments (member_id, email, source, energy, emotional, decision, leadership, relationship)
        values (${member.id}, ${member.email}, 'leah', ${scores.energy}, ${scores.emotional}, ${scores.decision}, ${scores.leadership}, ${scores.relationship})`;
    }
  }

  let message = own ? "Saved. Yours is on your My Blueprint page." : "Saved.";
  if (!own && pdf && form.get("notify") === "on" && (await wantsEmail(member.id, "blueprint_ready"))) {
    const sent = await sendEmail({
      to: member.email,
      memberId: member.id,
      kind: "blueprint_ready",
      dedupeKey: `blueprint:${member.id}:${pdfPath}`,
      ...blueprintReadyEmail({ firstName: member.first_name }),
    });
    if (sent) message = `Saved, and ${member.first_name} has her "Blueprint ready" email.`;
  }
  revalidateAll();
  return { ok: true, message };
}

// Monthly note, weekly question, Friday summary note --------------------------------------------

export async function postMonthNote(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const month = z.coerce.number().int().min(1).max(12).parse(form.get("month"));
  const note = z.string().trim().max(1500).parse(form.get("note") ?? "");
  await sql`update months set leah_note = ${note || null}, updated_at = now() where month = ${month}`;
  revalidateAll();
  return { ok: true, message: note ? "Your note is on the Welcome page." : "Note cleared." };
}

export async function postWeeklyQuestion(_prev: DeskState, form: FormData): Promise<DeskState> {
  const me = await requireAdmin();
  const body = z.string().trim().min(1).max(300).safeParse(form.get("question"));
  if (!body.success) return { error: "Write the question first." };
  const week = String(form.get("week_of") || weekOf(now(), me.time_zone));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return { error: "Choose a week." };
  const monday = mondayOf(new Date(`${week}T12:00:00Z`), "UTC");
  // Marked as hers, so loading her file of weekly notes again never puts the old question back.
  // Only the question: a corrected note for the same week still comes in with the file.
  await sql`
    insert into weekly_questions (week_of, body, question_edited_at) values (${monday}, ${body.data}, now())
    on conflict (week_of) do update set body = excluded.body, question_edited_at = now(), updated_at = now()`;
  revalidateAll();
  return { ok: true, message: "Posted at the Table." };
}

export async function saveSummaryNote(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const friday = String(form.get("friday") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(friday)) return { error: "Something went wrong with the date." };
  const body = z.string().trim().max(1500).parse(form.get("note") ?? "");
  if (body) {
    await sql`insert into summary_notes (week_of, body) values (${friday}, ${body}) on conflict (week_of) do update set body = excluded.body, updated_at = now()`;
  } else {
    await sql`delete from summary_notes where week_of = ${friday}`;
  }
  revalidatePath("/desk");
  return { ok: true, message: body ? "Your note will go out with Friday's summary." : "No note this week. That's fine too." };
}

// Sessions --------------------------------------------------------------------------------------

export async function saveMonth(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const month = z.coerce.number().int().min(1).max(12).parse(form.get("month"));
  const local = String(form.get("session_local") ?? "");
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return { error: "Please set a date and time." };
  const sessionAt = zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], "America/Chicago");
  const link = z.string().trim().max(500).parse(form.get("join_link") ?? "");
  if (link && !/^https:\/\//.test(link)) return { error: "The join link should start with https://" };
  const replay = z.string().trim().max(500).parse(form.get("replay_link") ?? "");
  if (replay && !/^https:\/\//.test(replay)) return { error: "The replay link should start with https://" };
  const pages = String(form.get("blueprint_pages") ?? "")
    .split(/\r?\n/)
    .map((line) => line.match(/^(.*?)\s*\|\s*(\d+)\s*$/))
    .filter(Boolean)
    .map((x) => ({ title: x![1].trim(), page: Number(x![2]) }));
  const t = (k: string, max = 300) => z.string().trim().max(max).parse(form.get(k) ?? "") || null;
  await sql`
    update months set
      session_at = ${sessionAt},
      session_minutes = ${z.coerce.number().int().min(15).max(600).catch(90).parse(form.get("session_minutes"))},
      join_link = ${link || null},
      replay_link = ${replay || null},
      theme = ${t("theme") ?? "Theme"},
      theme_title = ${t("theme_title") ?? "Theme"},
      one_line = ${t("one_line", 400) ?? ""},
      book = ${t("book")},
      book_author = ${t("book_author")},
      bonus_book = ${t("bonus_book")},
      blueprint_pages = ${sql.json(pages)},
      updated_at = now()
    where month = ${month}`;
  revalidateAll();
  return { ok: true, message: "Saved. Every subscribed calendar will pick this up on its next refresh." };
}

export async function saveDefaultJoinLink(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const link = z.string().trim().max(500).parse(form.get("default_join_link") ?? "");
  if (link && !/^https:\/\//.test(link)) return { error: "The link should start with https://" };
  await setSetting("default_join_link", link);
  await sql`update months set updated_at = now()`; // nudges calendars to refresh the events
  revalidateAll();
  return { ok: true, message: "Saved for every session without its own link." };
}

// Library ---------------------------------------------------------------------------------------

export async function saveLibraryItem(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const title = z.string().trim().min(1).max(120).safeParse(form.get("title"));
  if (!title.success) return { error: "Give it a title." };
  const description = z.string().trim().max(300).parse(form.get("description") ?? "");
  const group = String(form.get("group_key") ?? "for_you");
  if (!LIBRARY_GROUPS.some((g) => g.key === group)) return { error: "Choose a group." };
  const levels = form.getAll("levels").map(String).filter((l) => ["becoming", "legacy", "concierge"].includes(l));
  if (!levels.length) return { error: "Choose at least one level." };
  const months = form.getAll("months").map(Number).filter((n) => n >= 1 && n <= 12);
  const link = z.string().trim().max(500).parse(form.get("link_url") ?? "");
  const tone = String(form.get("cover_tone") ?? "cream");
  const hidden = form.get("hidden") === "on";
  let pdf: Buffer | null;
  try {
    pdf = await readPdf(form.get("file"));
  } catch (e) {
    return { error: (e as Error).message };
  }

  if (id) {
    const [old] = await sql<{ file_path: string | null; slug: string }[]>`select file_path, slug from library_items where id = ${id}`;
    if (!old) return { error: "That item isn't here anymore." };
    let filePath = old.file_path;
    if (pdf) {
      filePath = await putFile(`library/${old.slug}-${randomToken(6)}.pdf`, pdf, "application/pdf");
      await deleteFile(old.file_path);
    }
    await sql`
      update library_items set title = ${title.data}, description = ${description}, group_key = ${group}, levels = ${levels},
        featured_months = ${months}, link_url = ${link || null}, file_path = ${filePath}, cover_tone = ${tone}, hidden = ${hidden}
      where id = ${id}`;
  } else {
    if (!pdf && !link) return { error: "Add a PDF or a link." };
    const slug = `${title.data.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${randomToken(4).toLowerCase()}`;
    const filePath = pdf ? await putFile(`library/${slug}.pdf`, pdf, "application/pdf") : null;
    await sql`
      insert into library_items (slug, title, description, group_key, levels, featured_months, link_url, file_path, cover_tone, hidden, sort)
      values (${slug}, ${title.data}, ${description}, ${group}, ${levels}, ${months}, ${link || null}, ${filePath}, ${tone}, ${hidden},
              (select coalesce(max(sort), 0) + 10 from library_items))`;
  }
  revalidateAll();
  return { ok: true, message: id ? "Saved." : "Added. Women will see a gold dot on it." };
}

// Members ---------------------------------------------------------------------------------------

export async function addMember(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const parsed = z
    .object({
      first_name: z.string().trim().min(1),
      last_name: z.string().trim().default(""),
      email: z.string().trim().toLowerCase().email(),
      level: z.enum(["becoming", "legacy", "concierge"]),
      payment_plan: z.enum(["full", "3", "6", "12"]),
      honorific: z.string().trim().max(10).default(""),
    })
    .safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: "Please fill in her name, email and level." };
  const d = parsed.data;
  // The same woman under a second email would put her in twice: ask before adding her.
  if (form.get("add_anyway") !== "on") {
    const here = await sql<{ id: string; first_name: string; last_name: string; email: string }[]>`
      select id, first_name, last_name, lower(email) as email from members where role <> 'admin' and lower(email) <> ${d.email}`;
    const like = here.find((h) => pairKind({ id: "new", first_name: d.first_name, last_name: d.last_name, email: d.email }, h));
    if (like) {
      return {
        error: `${d.first_name} looks like someone already here: ${`${like.first_name} ${like.last_name}`.trim()} (${like.email}). If she is the same woman, change the email on her record instead. If she is someone new, tick "Add her anyway" and press Add her again.`,
      };
    }
  }
  const { member, created } = await createMember({
    firstName: d.first_name,
    lastName: d.last_name,
    email: d.email,
    level: d.level,
    paymentPlan: d.payment_plan,
    honorific: d.honorific,
  });
  if (!created) return { error: `${member.first_name} is already in the Lounge.` };
  if (form.get("invite") === "on") await sendInvitation(member);
  revalidateAll();
  return { ok: true, message: form.get("invite") === "on" ? `${member.first_name} is in, and her invitation is on its way.` : `${member.first_name} is in. Send her invitation when you're ready.` };
}

export async function updateMember(_prev: DeskState, form: FormData): Promise<DeskState> {
  const me = await requireAdmin();
  const member = await getMember(String(form.get("id") ?? ""));
  if (!member) return { error: "We couldn't find her." };
  const level = z.enum(["becoming", "legacy", "concierge"]).parse(form.get("level"));
  const plan = z.enum(["full", "3", "6", "12"]).parse(form.get("payment_plan"));
  const status = z.enum(["invited", "active", "paused", "alumna"]).parse(form.get("status"));
  const first = z.string().trim().min(1).max(60).parse(form.get("first_name"));
  const last = z.string().trim().max(60).parse(form.get("last_name") ?? "");
  const honorific = z.string().trim().max(10).parse(form.get("honorific") ?? "");
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return { error: "Please check her email." };
  if (member.id === me.id && status === "paused") return { error: "You can't pause your own account." };
  const clash = await sql`select 1 from members where lower(email) = ${email.data} and id <> ${member.id}`;
  if (clash.length) return { error: "Someone else already uses that email." };
  await sql`
    update members set level = ${level}, payment_plan = ${plan}, status = ${status}, first_name = ${first}, last_name = ${last},
      honorific = ${honorific}, email = ${email.data}
    where id = ${member.id}`;
  if (status === "paused") await sql`delete from sessions where member_id = ${member.id}`;
  revalidateAll();
  return { ok: true, message: "Saved." };
}

export async function resendInvitation(memberId: string): Promise<DeskState> {
  await requireAdmin();
  const member = await getMember(memberId);
  if (!member) return { error: "We couldn't find her." };
  const sent = await sendInvitation(member, { resend: true });
  revalidatePath("/desk");
  revalidatePath("/desk/people");
  if (!sent) return { error: `That email didn't go out. Try Copy join link and send it to ${member.first_name} yourself.` };
  return { ok: true, message: `A fresh link is on its way to ${member.first_name}.` };
}

// Becoming Buddies ------------------------------------------------------------------------------

export async function makeBuddyPairs(season: number): Promise<DeskState> {
  await requireAdmin();
  const s = z.number().int().min(1).max(4).parse(season);
  const members = await sql<{ id: string }[]>`select id from members where role = 'member' and status in ('invited', 'active') order by random()`;
  const past = await sql<{ season: number; group_no: number; member_id: string }[]>`select season, group_no, member_id from buddies where season <> ${s}`;
  const groups = new Map<string, string[]>();
  for (const p of past) groups.set(`${p.season}:${p.group_no}`, [...(groups.get(`${p.season}:${p.group_no}`) ?? []), p.member_id]);
  const { groups: made, repeats } = makeBuddyGroups(
    members.map((m) => m.id),
    [...groups.values()],
  );
  await sql.begin(async (tx) => {
    await tx`delete from buddies where season = ${s}`;
    for (const [i, g] of made.entries()) {
      for (const id of g) await tx`insert into buddies (season, group_no, member_id) values (${s}, ${i + 1}, ${id})`;
    }
  });
  revalidateAll();
  return {
    ok: true,
    message: repeats ? `New pairs are set. ${repeats === 1 ? "One pair has" : `${repeats} pairs have`} been together before; there was no way around it.` : "New pairs are set, and nobody repeats a past Buddy.",
  };
}

export async function goToDesk() {
  await requireAdmin();
  redirect("/desk");
}

// Sample women ----------------------------------------------------------------------------------

/** Fills the Lounge with sample women so Leah can see it lived in. Only before anyone real joins. */
export async function addSampleWomen(): Promise<DeskState> {
  await requireAdmin();
  if ((await realWomenCount(sql)) > 0) return { error: "Sample women can only be added before anyone real is in the Lounge." };
  // Without file storage on the live site, the samples come without their photos and PDFs.
  const files = env.storageProvider === "supabase" || !env.isProduction;
  const message = await fillSampleWomen(sql, { files });
  revalidatePath("/", "layout");
  return { ok: true, message };
}

/** Takes the sample women and everything they brought out of the Lounge. */
export async function clearSampleWomen(): Promise<DeskState> {
  await requireAdmin();
  if (env.demo) return { error: "The sample women stay in the preview, since everyone looking around shares them." };
  const n = await removeSampleWomen(sql);
  revalidatePath("/", "layout");
  return { ok: true, message: n ? `The ${n} sample women are gone. The Lounge is ready for the real twenty.` : "There were no sample women." };
}
