import type { Metadata } from "next";
import Link from "next/link";
import { createCourse } from "@/app/actions/courses";
import { requireAdmin } from "@/lib/auth";
import { allCourses } from "@/lib/data/courses";
import { levelLabel } from "@/lib/program";
import { formatMonthDay } from "@/lib/time";
import { CourseCover } from "@/components/CourseCover";
import { Icon } from "@/components/Icons";
import { DeskForm } from "../DeskForm";
import { ToneChoice } from "./CourseForms";

export const metadata: Metadata = { title: "Courses" };

export default async function DeskCoursesPage() {
  const me = await requireAdmin();
  const courses = await allCourses();
  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/desk" className="back-link">
          <Icon name="arrow" className="flip" /> Leah&apos;s Desk
        </Link>
        <p className="label" style={{ marginTop: 6 }}>
          Courses
        </p>
        <h1 className="page-title">Your courses.</h1>
        <p className="page-lede">
          Build a course one lesson at a time, with videos, workbooks and anything else you&apos;d hand someone across the table. Then choose who
          gets it: a Lounge level, your course clients, or both.
        </p>
      </header>

      {courses.length > 0 ? (
        <ul className="course-admin-list" aria-label="Your courses">
          {courses.map((c) => (
            <li key={c.id}>
              <Link href={`/desk/courses/${c.id}`} className="card card--link course-admin-row">
                <CourseCover title={c.title} tone={c.cover_tone} size="sm" />
                <span className="stack-xs" style={{ minWidth: 0 }}>
                  <span className="row" style={{ gap: 8 }}>
                    <span className={`tag ${c.status === "published" ? "tag--live" : ""}`}>{c.status === "published" ? "Published" : "Draft"}</span>
                    {c.levels.map((l) => (
                      <span key={l} className="tag">
                        {levelLabel(l, true)}
                      </span>
                    ))}
                  </span>
                  <strong className="course-admin-title">{c.title}</strong>
                  {c.subtitle && <span className="small">{c.subtitle}</span>}
                  <span className="meta small">
                    {c.lessons === 1 ? "1 lesson" : `${c.lessons} lessons`} · {c.people === 1 ? "1 person has it" : `${c.people} people have it`}
                    {c.finished > 0 && ` · ${c.finished} finished`} · changed {formatMonthDay(c.updated_at, me.time_zone)}
                  </span>
                </span>
                <Icon name="arrow" className="course-admin-go" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card card--plain">
          <p className="card-title" style={{ margin: 0 }}>
            No courses yet.
          </p>
          <p style={{ margin: "6px 0 0" }}>Start your first one below. It stays a draft, just for you, until you publish it.</p>
        </div>
      )}

      <section className="card stack-sm" aria-labelledby="new-course">
        <p className="label" id="new-course">
          Start a new course
        </p>
        <DeskForm action={createCourse} submit="Create the course">
          <div className="grid grid-2">
            <label className="field">
              <span>Title</span>
              <input type="text" name="title" required maxLength={120} placeholder="Leading From Peace" />
            </label>
            <label className="field">
              <span>A line under the title (optional)</span>
              <input type="text" name="subtitle" maxLength={200} placeholder="Six short lessons for calmer weeks" />
            </label>
          </div>
          <ToneChoice initial="navy" />
        </DeskForm>
      </section>
    </div>
  );
}
