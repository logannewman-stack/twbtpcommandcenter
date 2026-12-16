"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireMember } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { courseById, lessonFor, uniqueSlug } from "@/lib/data/courses";
import { tellPeopleAboutCourse } from "@/lib/data/course-mail";
import { env } from "@/lib/env";
import { LEVELS } from "@/lib/program";
import { contentTypeFor, deleteFile, fileSize, uploadTarget, type UploadTarget } from "@/lib/storage";
import { videoLinkProblem } from "@/lib/video";
import type { DeskState } from "./desk";

const TONES = ["navy", "cream", "blush", "gold"] as const;
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

function refresh(courseId?: string) {
  revalidatePath("/desk/courses");
  if (courseId) revalidatePath(`/desk/courses/${courseId}`);
  revalidatePath("/courses", "layout");
}

// Courses ---------------------------------------------------------------------------------------

export async function createCourse(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const title = z.string().trim().min(1).max(120).safeParse(form.get("title"));
  if (!title.success) return { error: "Give the course a title." };
  const subtitle = z.string().trim().max(200).parse(form.get("subtitle") ?? "");
  const tone = z.enum(TONES).catch("navy").parse(form.get("cover_tone"));
  const slug = await uniqueSlug(title.data);
  const [c] = await sql<{ id: string }[]>`
    insert into courses (slug, title, subtitle, cover_tone, sort)
    values (${slug}, ${title.data}, ${subtitle}, ${tone}, (select coalesce(max(sort), 0) + 10 from courses))
    returning id`;
  refresh();
  redirect(`/desk/courses/${c.id}`);
}

export async function saveCourse(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const course = await courseById(String(form.get("id") ?? ""));
  if (!course) return { error: "That course isn't here anymore." };
  const title = z.string().trim().min(1).max(120).safeParse(form.get("title"));
  if (!title.success) return { error: "Give the course a title." };
  const subtitle = z.string().trim().max(200).parse(form.get("subtitle") ?? "");
  const description = z.string().trim().max(6000).parse(form.get("description") ?? "");
  const tone = z.enum(TONES).catch(course.cover_tone).parse(form.get("cover_tone"));
  // The web address follows the title until the course is published, then stays put so links keep working.
  const slug = course.status === "draft" && title.data !== course.title ? await uniqueSlug(title.data, course.id) : course.slug;
  await sql`
    update courses set title = ${title.data}, subtitle = ${subtitle}, description = ${description}, cover_tone = ${tone},
      slug = ${slug}, updated_at = now()
    where id = ${course.id}`;
  refresh(course.id);
  return { ok: true, message: "Saved." };
}

/** Publish (and, if she likes, tell everyone who has it), or take back to a draft. */
export async function setCourseStatus(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const course = await courseById(String(form.get("id") ?? ""));
  if (!course) return { error: "That course isn't here anymore." };
  const status = z.enum(["draft", "published"]).parse(form.get("status"));
  if (status === "published") {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from course_lessons where course_id = ${course.id}`;
    if (!n) return { error: "Add at least one lesson before publishing." };
  }
  await sql`update courses set status = ${status}, updated_at = now() where id = ${course.id}`;
  let message = status === "published" ? "Published. Everyone who has it can open it now." : "Back to a draft. Only you and your team can see it.";
  if (status === "published" && form.get("notify") === "on") {
    const told = await tellPeopleAboutCourse(course.id);
    message = `Published, and ${told.summary}`;
  }
  refresh(course.id);
  return { ok: true, message };
}

export async function deleteCourse(courseId: string): Promise<DeskState> {
  await requireAdmin();
  const course = await courseById(courseId);
  if (!course) return { error: "That course isn't here anymore." };
  const files = await sql<{ p: string | null }[]>`
    select l.video_path as p from course_lessons l where l.course_id = ${course.id}
    union all select f.file_path from lesson_files f join course_lessons l on l.id = f.lesson_id where l.course_id = ${course.id}
    union all select ${course.cover_path}::text`;
  await sql`delete from courses where id = ${course.id}`;
  for (const f of files) await deleteFile(f.p).catch(() => undefined);
  refresh();
  redirect("/desk/courses");
}

// Who gets it -----------------------------------------------------------------------------------

export async function saveCourseLevels(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const course = await courseById(String(form.get("id") ?? ""));
  if (!course) return { error: "That course isn't here anymore." };
  const levels = form
    .getAll("levels")
    .map(String)
    .filter((l) => LEVELS.some((x) => x.key === l));
  const added = levels.filter((l) => !course.levels.includes(l));
  await sql`update courses set levels = ${levels}, updated_at = now() where id = ${course.id}`;
  let message = levels.length ? "Saved." : "Saved. No Lounge level has it now; only the people you add below.";
  if (added.length && course.status === "published" && form.get("notify") === "on") {
    const ids = await sql<{ id: string }[]>`select id from members where role = 'member' and status <> 'paused' and level = any(${added})`;
    const told = await tellPeopleAboutCourse(
      course.id,
      ids.map((r) => r.id),
    );
    message = `Saved, and ${told.summary}`;
  }
  refresh(course.id);
  return { ok: true, message };
}

export async function grantCourse(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const course = await courseById(String(form.get("id") ?? ""));
  if (!course) return { error: "That course isn't here anymore." };
  const ids = form.getAll("member_ids").map(String).filter(isId);
  if (!ids.length) return { error: "Choose at least one person." };
  const added = await sql<{ member_id: string }[]>`
    insert into course_grants (course_id, member_id)
    select ${course.id}, m.id from members m where m.id = any(${ids}::uuid[]) and m.role <> 'admin'
    on conflict do nothing
    returning member_id`;
  let message = added.length === 1 ? "Added." : `${added.length} people added.`;
  if (!added.length) message = "They already have it.";
  if (added.length && form.get("notify") === "on") {
    if (course.status === "published") {
      const told = await tellPeopleAboutCourse(
        course.id,
        added.map((a) => a.member_id),
      );
      message = `${message} ${told.summary[0].toUpperCase()}${told.summary.slice(1)}`;
    } else {
      message = `${message} They'll hear about it when you publish.`;
    }
  }
  refresh(course.id);
  return { ok: true, message };
}

export async function removeGrant(courseId: string, memberId: string): Promise<DeskState> {
  await requireAdmin();
  if (!isId(courseId) || !isId(memberId)) return { error: "Something went wrong." };
  await sql`delete from course_grants where course_id = ${courseId} and member_id = ${memberId}`;
  refresh(courseId);
  return { ok: true, message: "Removed. Her progress is kept if you add her back." };
}

// Lessons ---------------------------------------------------------------------------------------

export async function saveLesson(_prev: DeskState, form: FormData): Promise<DeskState> {
  await requireAdmin();
  const course = await courseById(String(form.get("course_id") ?? ""));
  if (!course) return { error: "That course isn't here anymore." };
  const id = String(form.get("id") ?? "");
  const title = z.string().trim().min(1).max(160).safeParse(form.get("title"));
  if (!title.success) return { error: "Give the lesson a title." };
  const summary = z.string().trim().max(300).parse(form.get("summary") ?? "");
  const body = z.string().trim().max(20000).parse(form.get("body") ?? "");
  const video = z.string().trim().max(500).parse(form.get("video_url") ?? "");
  const problem = videoLinkProblem(video);
  if (problem) return { error: problem };
  if (id) {
    if (!isId(id)) return { error: "Something went wrong." };
    const rows = await sql`
      update course_lessons set title = ${title.data}, summary = ${summary}, body = ${body}, video_url = ${video || null}, updated_at = now()
      where id = ${id} and course_id = ${course.id} returning id`;
    if (!rows.length) return { error: "That lesson isn't here anymore." };
  } else {
    await sql`
      insert into course_lessons (course_id, title, summary, body, video_url, sort)
      values (${course.id}, ${title.data}, ${summary}, ${body}, ${video || null},
              (select coalesce(max(sort), 0) + 10 from course_lessons where course_id = ${course.id}))`;
  }
  await sql`update courses set updated_at = now() where id = ${course.id}`;
  refresh(course.id);
  return { ok: true, message: id ? "Lesson saved." : "Lesson added. Add a video or files to it below." };
}

export async function deleteLesson(lessonId: string): Promise<DeskState> {
  await requireAdmin();
  if (!isId(lessonId)) return { error: "Something went wrong." };
  const [l] = await sql<{ course_id: string; video_path: string | null }[]>`select course_id, video_path from course_lessons where id = ${lessonId}`;
  if (!l) return { error: "That lesson isn't here anymore." };
  const files = await sql<{ file_path: string }[]>`select file_path from lesson_files where lesson_id = ${lessonId}`;
  await sql`delete from course_lessons where id = ${lessonId}`;
  await deleteFile(l.video_path).catch(() => undefined);
  for (const f of files) await deleteFile(f.file_path).catch(() => undefined);
  refresh(l.course_id);
  return { ok: true, message: "Lesson removed." };
}

export async function moveLesson(lessonId: string, dir: "up" | "down"): Promise<DeskState> {
  await requireAdmin();
  if (!isId(lessonId)) return { error: "Something went wrong." };
  const [l] = await sql<{ course_id: string }[]>`select course_id from course_lessons where id = ${lessonId}`;
  if (!l) return { error: "That lesson isn't here anymore." };
  const list = await sql<{ id: string }[]>`select id from course_lessons where course_id = ${l.course_id} order by sort, created_at`;
  const i = list.findIndex((x) => x.id === lessonId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  await sql.begin(async (tx) => {
    for (const [n, x] of list.entries()) await tx`update course_lessons set sort = ${(n + 1) * 10} where id = ${x.id}`;
  });
  refresh(l.course_id);
  return { ok: true };
}

// Uploads ---------------------------------------------------------------------------------------

export type UploadStart = { ok: true; target: UploadTarget; path: string } | { ok: false; error: string };

const MAX_UPLOAD_MB = 5000;

/**
 * Step one of an upload: a one time address for the browser to send this file to. Videos and
 * files go under the course, named with a random piece so nobody can guess them.
 */
export async function startUpload(input: { courseId: string; kind: "video" | "file"; name: string; size: number }): Promise<UploadStart> {
  await requireAdmin();
  const course = await courseById(input.courseId);
  if (!course) return { ok: false, error: "That course isn't here anymore." };
  const name = String(input.name ?? "").slice(0, 200);
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const type = contentTypeFor(name);
  if (type === "application/octet-stream") return { ok: false, error: "That kind of file can't go in a course. PDFs, Word, Excel, PowerPoint, Keynote, pictures, audio, video and zip files all can." };
  if (input.kind === "video" && !type.startsWith("video/")) return { ok: false, error: "Please choose a video file (MP4, MOV or WEBM)." };
  if (!(input.size > 0)) return { ok: false, error: "That file is empty." };
  if (input.size > MAX_UPLOAD_MB * 1024 * 1024) return { ok: false, error: "That file is too big to upload here. For a long video, use a YouTube, Vimeo or Loom link." };
  if (env.demo && input.size > 4 * 1024 * 1024)
    return { ok: false, error: "The preview takes files up to 4 MB. Once the Lounge has its own file storage, big files and videos are fine." };
  const base = name
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[^\w]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "file";
  const path = `courses/${course.id}/${input.kind}s/${randomToken(9)}-${base}.${ext}`;
  try {
    return { ok: true, path, target: await uploadTarget(path, type) };
  } catch (e) {
    console.error("startUpload", e);
    return { ok: false, error: "We couldn't get ready for that upload. Please try again in a minute." };
  }
}

function pathBelongs(path: string, courseId: string) {
  return path.startsWith(`courses/${courseId}/`) && !path.includes("..");
}

/** Step two: the file arrived, so put it on the lesson. */
export async function attachUpload(input: { lessonId: string; kind: "video" | "file"; path: string; name: string; size?: number }): Promise<DeskState> {
  await requireAdmin();
  if (!isId(input.lessonId)) return { error: "Something went wrong." };
  const [l] = await sql<{ course_id: string; video_path: string | null }[]>`select course_id, video_path from course_lessons where id = ${input.lessonId}`;
  if (!l) return { error: "That lesson isn't here anymore." };
  if (!pathBelongs(input.path, l.course_id)) return { error: "Something went wrong with that upload." };
  // The live preview can run on several servers, each with its own files, so there it takes the browser's word.
  const size = (await fileSize(input.path)) ?? (env.demo && Number(input.size) > 0 ? Number(input.size) : null);
  if (size === null) return { error: "The file didn't arrive. Please try again." };
  if (input.kind === "video") {
    await sql`update course_lessons set video_path = ${input.path}, updated_at = now() where id = ${input.lessonId}`;
    if (l.video_path && l.video_path !== input.path) await deleteFile(l.video_path).catch(() => undefined);
  } else {
    const name = String(input.name).trim().slice(0, 200) || "File";
    await sql`insert into lesson_files (lesson_id, name, file_path, size_bytes) values (${input.lessonId}, ${name}, ${input.path}, ${size})`;
  }
  refresh(l.course_id);
  return { ok: true, message: input.kind === "video" ? "Video added." : "File added." };
}

export async function removeLessonVideo(lessonId: string): Promise<DeskState> {
  await requireAdmin();
  if (!isId(lessonId)) return { error: "Something went wrong." };
  const [l] = await sql<{ course_id: string; video_path: string | null }[]>`select course_id, video_path from course_lessons where id = ${lessonId}`;
  if (!l) return { error: "That lesson isn't here anymore." };
  await sql`update course_lessons set video_path = null, updated_at = now() where id = ${lessonId}`;
  await deleteFile(l.video_path).catch(() => undefined);
  refresh(l.course_id);
  return { ok: true, message: "Video removed." };
}

export async function removeLessonFile(fileId: string): Promise<DeskState> {
  await requireAdmin();
  if (!isId(fileId)) return { error: "Something went wrong." };
  const [f] = await sql<{ file_path: string; course_id: string }[]>`
    delete from lesson_files f using course_lessons l where f.id = ${fileId} and l.id = f.lesson_id
    returning f.file_path, l.course_id`;
  if (!f) return { error: "That file isn't here anymore." };
  await deleteFile(f.file_path).catch(() => undefined);
  refresh(f.course_id);
  return { ok: true, message: "File removed." };
}

export async function renameLessonFile(fileId: string, name: string): Promise<DeskState> {
  await requireAdmin();
  const n = String(name ?? "").trim().slice(0, 200);
  if (!isId(fileId) || !n) return { error: "Give the file a name." };
  const [f] = await sql<{ course_id: string }[]>`
    update lesson_files f set name = ${n} from course_lessons l where f.id = ${fileId} and l.id = f.lesson_id returning l.course_id`;
  if (!f) return { error: "That file isn't here anymore." };
  refresh(f.course_id);
  return { ok: true, message: "Renamed." };
}

// Learning --------------------------------------------------------------------------------------

/** She finished a lesson (or wants to mark it as not done after all). */
export async function markLesson(lessonId: string, done: boolean): Promise<{ ok: boolean; error?: string }> {
  const me = await requireMember({ clients: true });
  const found = await lessonFor(me, lessonId);
  if (!found) return { ok: false, error: "This lesson isn't open to you." };
  if (done) {
    await sql`insert into lesson_progress (member_id, lesson_id) values (${me.id}, ${lessonId}) on conflict do nothing`;
  } else {
    await sql`delete from lesson_progress where member_id = ${me.id} and lesson_id = ${lessonId}`;
  }
  revalidatePath("/courses", "layout");
  revalidatePath(`/desk/courses/${found.course.id}`);
  return { ok: true };
}
