import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { courseFor } from "@/lib/data/courses";
import { videoEmbed } from "@/lib/video";
import { CourseCover } from "@/components/CourseCover";
import { Icon } from "@/components/Icons";
import { Prose } from "@/components/Prose";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const me = await requireMember({ clients: true });
  const view = await courseFor(me, (await params).slug);
  return { title: view?.course.title ?? "Course" };
}

export default async function CoursePage({ params }: Props) {
  const me = await requireMember({ clients: true });
  const view = await courseFor(me, (await params).slug);
  if (!view) notFound();
  const { course, lessons } = view;
  const done = lessons.filter((l) => l.done).length;
  const next = lessons.find((l) => !l.done) ?? lessons[0];
  const pct = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
  const finished = lessons.length > 0 && done === lessons.length;

  return (
    <div className="stack">
      <Link href="/courses" className="back-link">
        <Icon name="arrow" className="flip" /> My Courses
      </Link>

      {course.status === "draft" && (
        <p className="notice" role="status">
          This is a draft. Only you and your team can see it until you publish it from Courses on your Desk.
        </p>
      )}

      <header className="course-hero card">
        <CourseCover title={course.title} tone={course.cover_tone} size="lg" />
        <div className="stack-sm course-hero-text">
          <p className="label" style={{ margin: 0 }}>
            {lessons.length === 1 ? "1 lesson" : `${lessons.length} lessons`}
          </p>
          <h1 className="page-title" style={{ margin: 0 }}>
            {course.title}
          </h1>
          {course.subtitle && (
            <p className="page-lede" style={{ margin: 0 }}>
              {course.subtitle}
            </p>
          )}
          {lessons.length > 0 && (
            <div className="stack-xs" style={{ marginTop: 6 }}>
              <span className="progress" role="progressbar" aria-label="Your progress" aria-valuemin={0} aria-valuemax={lessons.length} aria-valuenow={done}>
                <i style={{ width: `${pct}%` }} />
              </span>
              <span className="small">{finished ? "You've finished every lesson. Beautifully done." : done ? `${done} of ${lessons.length} lessons done` : "You haven't started yet. Begin whenever you're ready."}</span>
            </div>
          )}
          {next && (
            <div>
              <Link className="btn btn--primary btn--lg" href={`/courses/${course.slug}/${next.id}`}>
                {finished ? "Start again from lesson one" : done ? "Continue" : "Begin the first lesson"}
                <Icon name="arrow" className="arrow" />
              </Link>
            </div>
          )}
        </div>
      </header>

      {course.description && (
        <section className="card" aria-label="About this course">
          <Prose text={course.description} />
        </section>
      )}

      <section className="stack-sm" aria-labelledby="lessons">
        <h2 className="section-title" id="lessons">
          Lessons
        </h2>
        {lessons.length ? (
          <ol className="lesson-list">
            {lessons.map((l, i) => {
              const hasVideo = Boolean(l.video_path || videoEmbed(l.video_url));
              return (
                <li key={l.id}>
                  <Link href={`/courses/${course.slug}/${l.id}`} className={`lesson-row${l.done ? " is-done" : ""}${next?.id === l.id && !finished ? " is-next" : ""}`}>
                    <span className="lesson-tick" aria-hidden="true">
                      {l.done ? <Icon name="check" /> : i + 1}
                    </span>
                    <span className="lesson-row-text">
                      <strong>{l.title}</strong>
                      {l.summary && <span className="small">{l.summary}</span>}
                    </span>
                    <span className="lesson-row-meta small">
                      {hasVideo && (
                        <span className="row" style={{ gap: 4 }}>
                          <Icon name="play" /> Video
                        </span>
                      )}
                      {l.files.length > 0 && (
                        <span className="row" style={{ gap: 4 }}>
                          <Icon name="download" /> {l.files.length}
                        </span>
                      )}
                      <span className="sr-only">{l.done ? "Done" : "Not done yet"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="card card--plain">The first lesson is on its way.</p>
        )}
      </section>
    </div>
  );
}
