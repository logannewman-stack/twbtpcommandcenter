import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  deleteCourse,
  deleteLesson,
  grantCourse,
  moveLesson,
  removeGrant,
  removeLessonFile,
  removeLessonVideo,
  saveCourse,
  saveCourseLevels,
  saveLesson,
  setCourseStatus,
} from "@/app/actions/courses";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { courseById, courseFor, learnersOf } from "@/lib/data/courses";
import { env } from "@/lib/env";
import { LEVELS, levelLabel } from "@/lib/program";
import { COURSE_FILE_TYPES } from "@/lib/storage";
import { formatMonthDay, now, timeAgo } from "@/lib/time";
import { videoEmbed } from "@/lib/video";
import { CourseCover } from "@/components/CourseCover";
import { FileUpload } from "@/components/FileUpload";
import { Icon } from "@/components/Icons";
import { DeskButton, DeskForm } from "../../DeskForm";
import { PeoplePicker, ToneChoice, type PickPerson } from "../CourseForms";

export const metadata: Metadata = { title: "Course" };

const ACCEPT_FILES = COURSE_FILE_TYPES.map((t) => `.${t}`).join(",");

function sizeText(n: number | null) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export default async function CourseEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const c = await courseById(id);
  if (!c) notFound();
  const view = await courseFor(me, c.slug);
  if (!view) notFound();
  const { course, lessons } = view;
  const learners = await learnersOf(course);
  const everyone = await sql<{ id: string; first_name: string; last_name: string; email: string; role: string; level: string; granted: boolean }[]>`
    select m.id, m.first_name, m.last_name, m.email, m.role, m.level,
      exists (select 1 from course_grants g where g.course_id = ${course.id} and g.member_id = m.id) as granted
    from members m where m.role <> 'admin' and m.status <> 'paused'
    order by (m.role = 'client') desc, m.first_name, m.last_name`;
  const granted = everyone.filter((p) => p.granted);
  const pickable: PickPerson[] = everyone
    .filter((p) => !p.granted)
    .map((p) => ({
      id: p.id,
      name: `${p.first_name} ${p.last_name}`.trim(),
      email: p.email,
      kind: p.role === "client" ? "Course client" : levelLabel(p.level, true),
    }));
  const passwords = new Set(
    learners.length
      ? (await sql<{ member_id: string }[]>`select member_id from member_passwords where member_id = any(${learners.map((l) => l.id)}::uuid[])`).map((r) => r.member_id)
      : [],
  );
  const published = course.status === "published";
  const tz = me.time_zone;

  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/desk/courses" className="back-link">
          <Icon name="arrow" className="flip" /> Courses
        </Link>
        <div className="course-editor-head">
          <CourseCover title={course.title} tone={course.cover_tone} size="sm" />
          <div className="stack-xs" style={{ minWidth: 0 }}>
            <p className="label" style={{ margin: 0 }}>
              {published ? "Published" : "Draft, just for you and your team"}
            </p>
            <h1 className="page-title" style={{ margin: 0 }}>
              {course.title}
            </h1>
            <p className="meta small" style={{ margin: 0 }}>
              {lessons.length === 1 ? "1 lesson" : `${lessons.length} lessons`} · {learners.length === 1 ? "1 person has it" : `${learners.length} people have it`}
            </p>
            <div className="row" style={{ gap: 10, marginTop: 8 }}>
              <Link className="btn btn--small" href={`/courses/${course.slug}`}>
                <Icon name="eye" /> See it as they will
              </Link>
            </div>
          </div>
        </div>
      </header>

      <section className={`card stack-sm ${published ? "" : "card--gold"}`} aria-labelledby="publish">
        <p className="label" id="publish">
          {published ? "It's live" : "Ready to share it?"}
        </p>
        {published ? (
          <DeskForm action={setCourseStatus} submit="Take it back to a draft" confirmText="Take this course back to a draft? Nobody but you and your team will see it until you publish again.">
            <input type="hidden" name="id" value={course.id} />
            <input type="hidden" name="status" value="draft" />
            <p style={{ margin: 0 }}>Everyone below can open it. You can keep adding lessons; they appear for everyone right away.</p>
          </DeskForm>
        ) : (
          <DeskForm action={setCourseStatus} submit="Publish the course">
            <input type="hidden" name="id" value={course.id} />
            <input type="hidden" name="status" value="published" />
            <p style={{ margin: 0 }}>
              While it&apos;s a draft, only you and your team can see it. Publishing opens it to everyone under Who gets it.
            </p>
            <label className="check">
              <input type="checkbox" name="notify" defaultChecked />
              <span>
                Email everyone who has it. People who haven&apos;t joined yet get their invitation, with their username and a link to choose a
                password.
              </span>
            </label>
          </DeskForm>
        )}
      </section>

      {/* About ------------------------------------------------------------------------------- */}
      <section className="card stack-sm" aria-labelledby="about">
        <p className="label" id="about">
          About the course
        </p>
        <DeskForm action={saveCourse} submit="Save">
          <input type="hidden" name="id" value={course.id} />
          <div className="grid grid-2">
            <label className="field">
              <span>Title</span>
              <input type="text" name="title" required maxLength={120} defaultValue={course.title} />
            </label>
            <label className="field">
              <span>A line under the title</span>
              <input type="text" name="subtitle" maxLength={200} defaultValue={course.subtitle} />
            </label>
          </div>
          <label className="field">
            <span>What it is, and who it&apos;s for</span>
            <textarea name="description" rows={5} maxLength={6000} defaultValue={course.description} placeholder="A few sentences they'll read before the first lesson." />
            <small>Leave a blank line between paragraphs.</small>
          </label>
          <ToneChoice initial={course.cover_tone} />
        </DeskForm>
      </section>

      {/* Lessons ----------------------------------------------------------------------------- */}
      <section className="stack-sm" aria-labelledby="lessons">
        <div>
          <p className="label" style={{ marginBottom: 6 }}>
            Lessons
          </p>
          <h2 className="section-title" id="lessons">
            {lessons.length ? "Open a lesson to change it, or add videos and files." : "Add your first lesson."}
          </h2>
        </div>
        {lessons.length > 0 && (
          <ol className="lesson-admin-list">
            {lessons.map((l, i) => {
              const embed = videoEmbed(l.video_url);
              return (
                <li key={l.id}>
                  <details className="card lesson-admin">
                    <summary>
                      <span className="lesson-no">{i + 1}</span>
                      <span className="lesson-admin-title">
                        <strong>{l.title}</strong>
                        <span className="small">
                          {[embed ? `${embed.provider} video` : l.video_path ? "Video" : null, l.files.length ? (l.files.length === 1 ? "1 file" : `${l.files.length} files`) : null]
                            .filter(Boolean)
                            .join(" · ") || "Words only"}
                        </span>
                      </span>
                      <Icon name="chevron" className="lesson-admin-open" />
                    </summary>
                    <div className="stack lesson-admin-body">
                      <DeskForm action={saveLesson} submit="Save the lesson">
                        <input type="hidden" name="course_id" value={course.id} />
                        <input type="hidden" name="id" value={l.id} />
                        <LessonFields title={l.title} summary={l.summary} body={l.body} video={l.video_url ?? ""} />
                      </DeskForm>

                      <div className="lesson-admin-media">
                        <div className="stack-xs">
                          <p className="field-label" style={{ margin: 0 }}>
                            A video file
                          </p>
                          {l.video_path ? (
                            <div className="row" style={{ gap: 10 }}>
                              <span className="file-chip">
                                <Icon name="course" /> {l.video_path.split("/").pop()?.replace(/^[^-]+-/, "")}
                              </span>
                              <DeskButton run={removeLessonVideo.bind(null, l.id)} label="Remove" confirmText="Remove this video from the lesson?" className="btn btn--small btn--quiet" />
                            </div>
                          ) : (
                            <>
                              <p className="small" style={{ margin: 0 }}>
                                {embed
                                  ? `The ${embed.provider} link above plays in this lesson. Upload a file only if you'd rather not use a link.`
                                  : "MP4, MOV or WEBM. A link from YouTube, Vimeo or Loom (above) works for any length."}
                              </p>
                              <FileUpload courseId={course.id} lessonId={l.id} kind="video" label="Upload a video" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" />
                            </>
                          )}
                        </div>
                        <div className="stack-xs">
                          <p className="field-label" style={{ margin: 0 }}>
                            Files to download
                          </p>
                          {l.files.length > 0 && (
                            <ul className="file-list">
                              {l.files.map((f) => (
                                <li key={f.id}>
                                  <span className="file-chip">
                                    <Icon name="download" /> {f.name}
                                    <span className="small">{sizeText(f.size_bytes)}</span>
                                  </span>
                                  <DeskButton run={removeLessonFile.bind(null, f.id)} label="Remove" confirmText={`Remove “${f.name}”?`} className="btn btn--small btn--quiet" />
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="small" style={{ margin: 0 }}>
                            Workbooks, worksheets, slides, audio. Choose several at once if you like.
                          </p>
                          <FileUpload courseId={course.id} lessonId={l.id} kind="file" label="Add files" accept={ACCEPT_FILES} />
                        </div>
                      </div>

                      <div className="row lesson-admin-foot">
                        {i > 0 && <DeskButton run={moveLesson.bind(null, l.id, "up")} label="Move up" className="btn btn--small btn--quiet" />}
                        {i < lessons.length - 1 && <DeskButton run={moveLesson.bind(null, l.id, "down")} label="Move down" className="btn btn--small btn--quiet" />}
                        <span style={{ flex: 1 }} />
                        <DeskButton
                          run={deleteLesson.bind(null, l.id)}
                          label="Delete this lesson"
                          confirmText={`Delete “${l.title}” and its video and files? This can't be undone.`}
                          className="btn btn--small btn--danger"
                        />
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        )}
        <div className="card stack-sm">
          <p className="label">{lessons.length ? "Add another lesson" : "Your first lesson"}</p>
          <DeskForm action={saveLesson} submit="Add the lesson" clearOnSave>
            <input type="hidden" name="course_id" value={course.id} />
            <LessonFields title="" summary="" body="" video="" />
            <p className="small" style={{ margin: 0 }}>
              Once it&apos;s added, open it above to upload a video or files.
            </p>
          </DeskForm>
        </div>
      </section>

      {/* Who gets it ------------------------------------------------------------------------- */}
      <section className="stack-sm" aria-labelledby="who">
        <div>
          <p className="label" style={{ marginBottom: 6 }}>
            Who gets it
          </p>
          <h2 className="section-title" id="who">
            A whole Lounge level, people one by one, or both.
          </h2>
        </div>
        <div className="grid grid-2">
          <div className="card stack-sm">
            <p className="label">Owners&rsquo; Lounge levels</p>
            <DeskForm action={saveCourseLevels} submit="Save levels">
              <input type="hidden" name="id" value={course.id} />
              <div>
                {LEVELS.map((lv) => (
                  <label key={lv.key} className="check">
                    <input type="checkbox" name="levels" value={lv.key} defaultChecked={course.levels.includes(lv.key)} />
                    <span>{lv.label}</span>
                  </label>
                ))}
              </div>
              <label className="check">
                <input type="checkbox" name="notify" defaultChecked={published} />
                <span>Email the women of any level I just added{published ? "" : " (once it's published)"}</span>
              </label>
              <p className="small" style={{ margin: 0 }}>
                Every woman at a chosen level sees it under Courses in her Lounge, including anyone who joins later.
              </p>
            </DeskForm>
          </div>
          <div className="card stack-sm">
            <p className="label">Add people one by one</p>
            <DeskForm action={grantCourse} submit="Give them the course" clearOnSave>
              <input type="hidden" name="id" value={course.id} />
              <PeoplePicker people={pickable} />
              <label className="check">
                <input type="checkbox" name="notify" defaultChecked />
                <span>
                  Email them{published ? "" : " once it's published"}. Anyone who hasn&apos;t joined gets her invitation with her username.
                </span>
              </label>
            </DeskForm>
            <p className="small" style={{ margin: 0 }}>
              Someone new? <Link href={`/desk/people?course=${course.id}`}>Add them in People and invitations</Link>, and they&apos;ll get this course
              with their invitation.
            </p>
          </div>
        </div>
      </section>

      {/* Progress ---------------------------------------------------------------------------- */}
      <section className="stack-sm" aria-labelledby="progress">
        <div>
          <p className="label" style={{ marginBottom: 6 }}>
            How everyone is doing
          </p>
          <h2 className="section-title" id="progress">
            {learners.length ? `${learners.length === 1 ? "1 person has" : `${learners.length} people have`} this course.` : "Nobody has this course yet."}
          </h2>
        </div>
        {learners.length > 0 && (
          <div className="card card--flat" style={{ padding: 0, overflow: "hidden" }}>
            <ul className="learner-list">
              {learners.map((p) => {
                const pct = lessons.length ? Math.round((p.done / lessons.length) * 100) : 0;
                const account = passwords.has(p.id) || p.status === "active" ? "Joined" : env.demo ? "Invited" : p.status === "invited" ? "Invited, not in yet" : "Joined";
                const isGrant = granted.some((g) => g.id === p.id);
                return (
                  <li key={p.id} className="learner-row">
                    <span className="learner-who">
                      {p.role === "member" ? (
                        <Link href={`/desk/women/${p.id}`}>
                          <strong>
                            {p.first_name} {p.last_name}
                          </strong>
                        </Link>
                      ) : (
                        <strong>
                          {p.first_name} {p.last_name}
                        </strong>
                      )}
                      <span className="small">
                        {p.role === "client" ? "Course client" : levelLabel(p.level, true)} · {account}
                      </span>
                    </span>
                    <span className="learner-progress">
                      <span className="progress" role="progressbar" aria-label={`${p.first_name}'s progress`} aria-valuemin={0} aria-valuemax={lessons.length} aria-valuenow={p.done}>
                        <i style={{ width: `${pct}%` }} />
                      </span>
                      <span className="small">
                        {lessons.length && p.done === lessons.length ? "Finished" : `${p.done} of ${lessons.length}`}
                        {p.last_done_at ? ` · ${timeAgo(p.last_done_at, now(), tz)}` : p.last_seen_at ? ` · last visit ${formatMonthDay(p.last_seen_at, tz)}` : ""}
                      </span>
                    </span>
                    <span className="learner-act">
                      {isGrant && (
                        <DeskButton
                          run={removeGrant.bind(null, course.id, p.id)}
                          label="Remove"
                          confirmText={`Take this course away from ${p.first_name}? Her progress is kept if you add her back.`}
                          className="btn btn--small btn--quiet"
                        />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <section className="card card--plain stack-sm" aria-labelledby="remove-course">
        <p className="label" id="remove-course">
          Delete the course
        </p>
        <p style={{ margin: 0 }}>This removes every lesson, video and file in it, and everyone&apos;s progress. It can&apos;t be undone.</p>
        <div>
          <DeskButton
            run={deleteCourse.bind(null, course.id)}
            label="Delete this course"
            confirmText={`Delete “${course.title}” for good, with every lesson, video and file?`}
            className="btn btn--small btn--danger"
          />
        </div>
      </section>
    </div>
  );
}

function LessonFields({ title, summary, body, video }: { title: string; summary: string; body: string; video: string }) {
  return (
    <>
      <div className="grid grid-2">
        <label className="field">
          <span>Lesson title</span>
          <input type="text" name="title" required maxLength={160} defaultValue={title} placeholder="Where your week really goes" />
        </label>
        <label className="field">
          <span>Video link (optional)</span>
          <input type="url" name="video_url" maxLength={500} defaultValue={video} placeholder="https://vimeo.com/..." />
          <small>YouTube, Vimeo, Loom or Wistia. Unlisted is fine.</small>
        </label>
      </div>
      <label className="field">
        <span>One line about it (optional)</span>
        <input type="text" name="summary" maxLength={300} defaultValue={summary} placeholder="Shown in the list of lessons" />
      </label>
      <label className="field">
        <span>What you&apos;d like them to read (optional)</span>
        <textarea name="body" rows={6} maxLength={20000} defaultValue={body} placeholder="Notes, a reflection question, the homework. Leave a blank line between paragraphs." />
      </label>
    </>
  );
}
