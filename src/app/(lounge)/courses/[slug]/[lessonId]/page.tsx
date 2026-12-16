import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { courseFor } from "@/lib/data/courses";
import { signedUrl } from "@/lib/storage";
import { videoEmbed } from "@/lib/video";
import { Icon } from "@/components/Icons";
import { Prose } from "@/components/Prose";
import { LessonDone } from "./LessonDone";

type Props = { params: Promise<{ slug: string; lessonId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const me = await requireMember({ clients: true });
  const { slug, lessonId } = await params;
  const view = await courseFor(me, slug);
  return { title: view?.lessons.find((l) => l.id === lessonId)?.title ?? "Lesson" };
}

function sizeText(n: number | null) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export default async function LessonPage({ params }: Props) {
  const me = await requireMember({ clients: true });
  const { slug, lessonId } = await params;
  const view = await courseFor(me, slug);
  if (!view) notFound();
  const { course, lessons } = view;
  const i = lessons.findIndex((l) => l.id === lessonId);
  if (i < 0) notFound();
  const lesson = lessons[i];
  const prev = lessons[i - 1];
  const next = lessons[i + 1];
  const embed = videoEmbed(lesson.video_url);
  // Video links last six hours, so a long lesson can be paused and finished later.
  const videoSrc = !embed && lesson.video_path ? await signedUrl(lesson.video_path, { expiresIn: 6 * 3600 }) : null;
  const files = await Promise.all(
    lesson.files.map(async (f) => ({
      ...f,
      href: await signedUrl(f.file_path, { expiresIn: 6 * 3600, download: `${f.name}.${f.file_path.split(".").pop()}` }),
      ext: (f.file_path.split(".").pop() ?? "").toUpperCase(),
    })),
  );
  const done = lessons.filter((l) => l.done).length;

  return (
    <div className="lesson-layout">
      <div className="stack lesson-main">
        <nav className="row" style={{ gap: 8, flexWrap: "wrap" }} aria-label="Where you are">
          <Link href={`/courses/${course.slug}`} className="back-link">
            <Icon name="arrow" className="flip" /> {course.title}
          </Link>
        </nav>
        <header className="stack-xs">
          <p className="label" style={{ margin: 0 }}>
            Lesson {i + 1} of {lessons.length}
          </p>
          <h1 className="page-title" style={{ margin: 0 }}>
            {lesson.title}
          </h1>
          {lesson.summary && (
            <p className="page-lede" style={{ margin: 0 }}>
              {lesson.summary}
            </p>
          )}
        </header>

        {embed && (
          <div className="lesson-video">
            <iframe
              src={embed.src}
              title={`${lesson.title} (video)`}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}
        {videoSrc && (
          <div className="lesson-video">
            <video src={videoSrc} controls playsInline preload="metadata" controlsList="nodownload">
              Your browser can&apos;t play this video here.
            </video>
          </div>
        )}

        {lesson.body && (
          <section className="card">
            <Prose text={lesson.body} />
          </section>
        )}

        {files.length > 0 && (
          <section className="stack-sm" aria-labelledby="files">
            <h2 className="section-title" id="files" style={{ fontSize: 22 }}>
              To download
            </h2>
            <ul className="download-list">
              {files.map((f) => (
                <li key={f.id}>
                  <a href={f.href} className="card card--link download-row" download>
                    <span className="download-ext" aria-hidden="true">
                      {f.ext}
                    </span>
                    <span className="stack-xs" style={{ minWidth: 0 }}>
                      <strong>{f.name}</strong>
                      <span className="small">
                        {f.ext} file{f.size_bytes ? ` · ${sizeText(f.size_bytes)}` : ""}
                      </span>
                    </span>
                    <Icon name="download" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <LessonDone key={lesson.id} lessonId={lesson.id} done={lesson.done} nextHref={next ? `/courses/${course.slug}/${next.id}` : null} last={!next} />

        <nav className="lesson-pager" aria-label="Lessons">
          {prev ? (
            <Link href={`/courses/${course.slug}/${prev.id}`} className="lesson-pager-link">
              <span className="small">Previous</span>
              <strong>{prev.title}</strong>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={`/courses/${course.slug}/${next.id}`} className="lesson-pager-link lesson-pager-link--next">
              <span className="small">Next</span>
              <strong>{next.title}</strong>
            </Link>
          ) : (
            <Link href={`/courses/${course.slug}`} className="lesson-pager-link lesson-pager-link--next">
              <span className="small">That&apos;s the last lesson</span>
              <strong>Back to the course</strong>
            </Link>
          )}
        </nav>
      </div>

      <aside className="lesson-side card" aria-label="All lessons">
        <p className="label">
          {course.title} · {done} of {lessons.length} done
        </p>
        <ol className="lesson-side-list">
          {lessons.map((l, n) => (
            <li key={l.id}>
              <Link href={`/courses/${course.slug}/${l.id}`} aria-current={l.id === lesson.id ? "page" : undefined} className={l.done ? "is-done" : ""}>
                <span className="lesson-tick" aria-hidden="true">
                  {l.done ? <Icon name="check" /> : n + 1}
                </span>
                <span>{l.title}</span>
              </Link>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
