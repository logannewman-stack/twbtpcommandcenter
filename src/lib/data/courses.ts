// Leah's courses: who may see each one, its lessons, and how far each person has come.
//
// A course is visible to:
//   - Leah and her team, always (drafts too, so she can look before publishing);
//   - once published, anyone Leah added to it one by one (course_grants);
//   - once published, every Owners' Lounge woman at a level the course is open to (courses.levels).
import { sql } from "@/lib/db";
import type { Member } from "@/lib/types";

export type Course = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  cover_tone: "navy" | "cream" | "blush" | "gold";
  cover_path: string | null;
  status: "draft" | "published";
  levels: string[];
  sort: number;
  created_at: Date;
  updated_at: Date;
};

export type Lesson = {
  id: string;
  course_id: string;
  title: string;
  summary: string;
  body: string;
  video_url: string | null;
  video_path: string | null;
  sort: number;
  created_at: Date;
  updated_at: Date;
};

export type LessonFile = { id: string; lesson_id: string; name: string; file_path: string; size_bytes: number | null; created_at: Date };

type Viewer = Pick<Member, "id" | "role" | "level">;

/** The rule above, as a SQL condition on a course aliased `c`. */
function visibleTo(v: Viewer) {
  const admin = v.role === "admin";
  const lounge = v.role === "member";
  return sql`(
    ${admin}
    or (c.status = 'published' and (
      exists (select 1 from course_grants g where g.course_id = c.id and g.member_id = ${v.id})
      or (${lounge} and ${v.level} = any(c.levels))
    ))
  )`;
}

export type CourseCard = Course & { lessons: number; done: number; next_lesson: string | null; last_done_at: Date | null };

/** Her courses, with how many lessons she has finished and where to pick up. */
export async function coursesFor(v: Viewer): Promise<CourseCard[]> {
  return sql<CourseCard[]>`
    select c.*,
      (select count(*)::int from course_lessons l where l.course_id = c.id) as lessons,
      (select count(*)::int from lesson_progress p join course_lessons l on l.id = p.lesson_id
         where l.course_id = c.id and p.member_id = ${v.id}) as done,
      (select l.id from course_lessons l where l.course_id = c.id
         and not exists (select 1 from lesson_progress p where p.lesson_id = l.id and p.member_id = ${v.id})
         order by l.sort, l.created_at limit 1) as next_lesson,
      (select max(p.completed_at) from lesson_progress p join course_lessons l on l.id = p.lesson_id
         where l.course_id = c.id and p.member_id = ${v.id}) as last_done_at
    from courses c
    where ${visibleTo(v)}
    order by c.sort, c.created_at`;
}

/** How many courses she can open: the menu shows Courses to Lounge women only when there is one. */
export async function courseCountFor(v: Viewer): Promise<number> {
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from courses c where ${visibleTo(v)} and c.status = 'published'`;
  return n;
}

export type CourseView = {
  course: Course;
  lessons: (Lesson & { done: boolean; files: LessonFile[] })[];
};

/** One course with its lessons, or null when she may not see it. */
export async function courseFor(v: Viewer, slug: string): Promise<CourseView | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const [course] = await sql<Course[]>`select c.* from courses c where c.slug = ${slug} and ${visibleTo(v)}`;
  if (!course) return null;
  const lessons = await sql<(Lesson & { done: boolean })[]>`
    select l.*, exists (select 1 from lesson_progress p where p.lesson_id = l.id and p.member_id = ${v.id}) as done
    from course_lessons l where l.course_id = ${course.id} order by l.sort, l.created_at`;
  const files = lessons.length
    ? await sql<LessonFile[]>`select * from lesson_files where lesson_id in ${sql(lessons.map((l) => l.id))} order by created_at`
    : [];
  return { course, lessons: lessons.map((l) => ({ ...l, files: files.filter((f) => f.lesson_id === l.id) })) };
}

/** Titles of the published courses she has, for her invitation email. */
export async function courseTitlesFor(v: Viewer): Promise<string[]> {
  const rows = await sql<{ title: string }[]>`select c.title from courses c where ${visibleTo(v)} and c.status = 'published' order by c.sort, c.created_at`;
  return rows.map((r) => r.title);
}

// For Leah --------------------------------------------------------------------------------------

export type CourseRow = Course & { lessons: number; people: number; finished: number };

export async function allCourses(): Promise<CourseRow[]> {
  return sql<CourseRow[]>`
    select c.*,
      (select count(*)::int from course_lessons l where l.course_id = c.id) as lessons,
      (select count(*)::int from members m where m.status <> 'paused' and (
         exists (select 1 from course_grants g where g.course_id = c.id and g.member_id = m.id)
         or (m.role = 'member' and m.level = any(c.levels)))) as people,
      (select count(*)::int from members m where m.status <> 'paused'
         and (select count(*) from lesson_progress p join course_lessons l on l.id = p.lesson_id where l.course_id = c.id and p.member_id = m.id)
           = (select count(*) from course_lessons l where l.course_id = c.id)
         and exists (select 1 from course_lessons l where l.course_id = c.id)
         and (exists (select 1 from course_grants g where g.course_id = c.id and g.member_id = m.id)
              or (m.role = 'member' and m.level = any(c.levels)))) as finished
    from courses c order by c.sort, c.created_at`;
}

export async function courseById(id: string): Promise<Course | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [c] = await sql<Course[]>`select * from courses where id = ${id}`;
  return c ?? null;
}

export type Learner = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: Member["role"];
  level: Member["level"];
  status: Member["status"];
  granted: boolean;
  done: number;
  last_done_at: Date | null;
  last_seen_at: Date | null;
};

/** Everyone who has this course (one by one, or through her Lounge level), with how far each has come. */
export async function learnersOf(course: Course): Promise<Learner[]> {
  return sql<Learner[]>`
    select m.id, m.first_name, m.last_name, m.email, m.role, m.level, m.status, m.last_seen_at,
      exists (select 1 from course_grants g where g.course_id = ${course.id} and g.member_id = m.id) as granted,
      (select count(*)::int from lesson_progress p join course_lessons l on l.id = p.lesson_id
         where l.course_id = ${course.id} and p.member_id = m.id) as done,
      (select max(p.completed_at) from lesson_progress p join course_lessons l on l.id = p.lesson_id
         where l.course_id = ${course.id} and p.member_id = m.id) as last_done_at
    from members m
    where m.role <> 'admin' and m.status <> 'paused' and (
      exists (select 1 from course_grants g where g.course_id = ${course.id} and g.member_id = m.id)
      or (m.role = 'member' and m.level = any(${course.levels}::text[])))
    order by m.first_name, m.last_name`;
}

/** A web address piece from a title: "Leading From Peace" becomes "leading-from-peace". */
export function slugFor(title: string): string {
  const base = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return base || "course";
}

export async function uniqueSlug(title: string, exceptId?: string): Promise<string> {
  const base = slugFor(title);
  for (let i = 1; i < 200; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const [hit] = await sql<{ id: string }[]>`select id from courses where slug = ${slug} and (${exceptId ?? null}::uuid is null or id <> ${exceptId ?? null}::uuid)`;
    if (!hit) return slug;
  }
  return `${base}-${Date.now()}`;
}

/** The lesson and its course, when she may open it. */
export async function lessonFor(v: Viewer, lessonId: string): Promise<{ lesson: Lesson; course: Course } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) return null;
  const [row] = await sql<{ lesson: Lesson; course: Course }[]>`
    select to_jsonb(l.*) as lesson, to_jsonb(c.*) as course
    from course_lessons l join courses c on c.id = l.course_id
    where l.id = ${lessonId} and ${visibleTo(v)}`;
  return row ?? null;
}

/** Everyone who should hear about this course, for its "it's ready" email. */
export async function peopleWithCourse(courseId: string, only?: string[]): Promise<Member[]> {
  return sql<Member[]>`
    select m.* from members m join courses c on c.id = ${courseId}
    where m.role <> 'admin' and m.status <> 'paused'
      and (exists (select 1 from course_grants g where g.course_id = c.id and g.member_id = m.id)
           or (m.role = 'member' and m.level = any(c.levels)))
      and (${only ?? null}::uuid[] is null or m.id = any(${only ?? null}::uuid[]))
    order by m.first_name`;
}
