import "server-only";
import { sql } from "@/lib/db";
import { courseById, peopleWithCourse } from "@/lib/data/courses";
import { sendInvitation } from "@/lib/data/members";
import { sendEmail } from "@/lib/email/send";
import { courseReadyEmail } from "@/lib/email/templates";
import { env, loungeUrl } from "@/lib/env";

/**
 * Lets people know a course is open to them. Someone who has already come in gets a short "new
 * for you" note; someone who hasn't joined yet gets her invitation, with her username and a link
 * to choose her password. Nobody hears about the same course twice from this note.
 */
export async function tellPeopleAboutCourse(courseId: string, only?: string[]): Promise<{ sent: number; summary: string }> {
  const course = await courseById(courseId);
  if (!course || course.status !== "published") return { sent: 0, summary: "nobody was emailed, since the course isn't published yet." };
  if (!env.canSendEmail) {
    return { sent: 0, summary: "no emails went out, since email isn't set up yet. Use Copy join link in People and invitations to send links yourself." };
  }
  const people = await peopleWithCourse(courseId, only);
  const withPassword = new Set(
    people.length
      ? (await sql<{ member_id: string }[]>`select member_id from member_passwords where member_id = any(${people.map((p) => p.id)}::uuid[])`).map((r) => r.member_id)
      : [],
  );
  let sent = 0;
  for (const p of people) {
    let ok: boolean;
    if (withPassword.has(p.id) || p.status === "active" || p.status === "alumna") {
      ok = await sendEmail({
        to: p.email,
        memberId: p.id,
        kind: "course_ready",
        dedupeKey: `course_ready:${courseId}:${p.id}`,
        ...courseReadyEmail({ firstName: p.first_name, title: course.title, href: loungeUrl(`/courses/${course.slug}`) }),
      });
    } else {
      ok = await sendInvitation(p, { resend: true });
    }
    if (ok) sent++;
  }
  const summary = !people.length
    ? "nobody has it yet, so no emails went out."
    : sent === 0
      ? "everyone had already heard about it."
      : `${sent === 1 ? "one email" : `${sent} emails`} went out${env.demo ? " (in the preview, emails show as sent but nothing leaves the site)" : ""}.`;
  return { sent, summary };
}
