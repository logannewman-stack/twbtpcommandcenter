import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { coursesFor } from "@/lib/data/courses";
import { groupsFor } from "@/lib/data/groups";
import { privateLineUnread } from "@/lib/data/private-line";
import { hasPrivateLine } from "@/lib/types";
import { now, timeAgo } from "@/lib/time";
import { CourseCover } from "@/components/CourseCover";
import { Icon } from "@/components/Icons";

export const metadata: Metadata = { title: "My Courses" };

export default async function MyCoursesPage() {
  const me = await requireMember({ clients: true });
  const all = await coursesFor(me);
  // Leah sees drafts too; everyone else only what's published.
  const courses = me.role === "admin" ? all : all.filter((c) => c.status === "published");
  const started = courses.filter((c) => c.done > 0 && c.done < c.lessons).sort((a, b) => (b.last_done_at?.getTime() ?? 0) - (a.last_done_at?.getTime() ?? 0));
  const pickUp = started[0];
  const isClient = me.role === "client";
  // Coaching clients and group members find their line to Leah and their groups here too.
  const line = isClient && hasPrivateLine(me);
  const unread = line ? await privateLineUnread(me) : 0;
  const groups = isClient ? await groupsFor(me) : [];
  const withLeah = line || groups.length > 0;

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">{isClient ? "Courses with Leah" : "Courses"}</p>
        <h1 className="page-title">{isClient ? `Welcome, ${me.first_name}.` : "Your courses."}</h1>
        <p className="page-lede">
          {courses.length
            ? "Go at your own pace. Your place is saved in every course, so you can pick up right where you left off."
            : withLeah
              ? "Your work with Leah lives here, in one private place."
              : "When Leah opens a course for you, it will be right here."}
        </p>
      </header>

      {withLeah && (
        <ul className="with-leah" aria-label="With Leah">
          {line && (
            <li>
              <Link href="/private" className="card card--navy card--link with-leah-card">
                <Icon name="letter" />
                <span className="stack-xs">
                  <span className="card-title" style={{ margin: 0 }}>
                    My line to Leah
                  </span>
                  <span className="meta">{unread ? `${unread === 1 ? "A new note" : `${unread} new notes`} from Leah` : "Just you and Leah. Write anytime."}</span>
                </span>
                <Icon name="arrow" className="arrow" />
              </Link>
            </li>
          )}
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/groups/${g.id}`} className="card card--link with-leah-card">
                <Icon name="people" />
                <span className="stack-xs">
                  <span className="card-title" style={{ margin: 0 }}>
                    {g.name}
                  </span>
                  <span className="meta">{g.unread ? `${g.unread} new since you last looked` : "Your group's own table"}</span>
                </span>
                <Icon name="arrow" className="arrow" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pickUp && pickUp.next_lesson && (
        <Link href={`/courses/${pickUp.slug}/${pickUp.next_lesson}`} className="card card--navy card--link course-resume">
          <span className="stack-xs">
            <span className="label">Pick up where you left off</span>
            <span className="card-title" style={{ margin: 0 }}>
              {pickUp.title}
            </span>
            <span className="meta">
              {pickUp.done} of {pickUp.lessons} lessons done{pickUp.last_done_at ? ` · last one ${timeAgo(pickUp.last_done_at, now(), me.time_zone)}` : ""}
            </span>
          </span>
          <span className="btn btn--primary">
            Keep going <Icon name="arrow" className="arrow" />
          </span>
        </Link>
      )}

      {courses.length > 0 ? (
        <ul className="course-grid" aria-label="Your courses">
          {courses.map((c) => {
            const finished = c.lessons > 0 && c.done === c.lessons;
            const pct = c.lessons ? Math.round((c.done / c.lessons) * 100) : 0;
            return (
              <li key={c.id}>
                <Link href={`/courses/${c.slug}`} className="card card--link course-card">
                  <CourseCover title={c.title} tone={c.cover_tone} kicker={c.status === "draft" ? "Draft" : finished ? "Finished" : "Course"} />
                  <span className="stack-xs">
                    <strong className="course-card-title">{c.title}</strong>
                    {c.subtitle && <span className="small">{c.subtitle}</span>}
                  </span>
                  <span className="course-card-foot">
                    <span className="progress" role="progressbar" aria-label={`${c.title} progress`} aria-valuemin={0} aria-valuemax={c.lessons} aria-valuenow={c.done}>
                      <i style={{ width: `${pct}%` }} />
                    </span>
                    <span className="small">
                      {finished ? "All done. Watch again anytime." : c.done ? `${c.done} of ${c.lessons} lessons` : c.lessons === 1 ? "1 lesson" : `${c.lessons} lessons`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : withLeah ? null : (
        <div className="card card--plain empty-state">
          <Icon name="course" className="empty-icon" />
          <p className="card-title" style={{ margin: 0 }}>
            Nothing here yet.
          </p>
          <p style={{ margin: 0 }}>Leah will let you know by email when your first course is ready.</p>
        </div>
      )}
    </div>
  );
}
