"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markLesson } from "@/app/actions/courses";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";

/** "I've finished this lesson", which also takes her on to the next one. */
export function LessonDone({ lessonId, done, nextHref, last }: { lessonId: string; done: boolean; nextHref: string | null; last: boolean }) {
  const router = useRouter();
  const [isDone, setDone] = useState(done);
  const [pending, start] = useTransition();
  const run = (value: boolean) =>
    start(async () => {
      const r = await markLesson(lessonId, value);
      if (!r.ok) return toast(r.error ?? "That didn't save. Please try again.");
      setDone(value);
      if (value && nextHref) {
        toast("Lesson done. On to the next one.");
        router.push(nextHref);
      } else {
        toast(value ? (last ? "That's the whole course. Beautifully done." : "Lesson done.") : "Marked as not done yet.");
        router.refresh();
      }
    });
  if (isDone) {
    return (
      <div className="lesson-done is-done">
        <span className="lesson-done-badge">
          <Icon name="check" /> You finished this lesson
        </span>
        {nextHref && (
          <Link className="btn btn--primary" href={nextHref}>
            Next lesson <Icon name="arrow" className="arrow" />
          </Link>
        )}
        <button type="button" className="link-button small" disabled={pending} onClick={() => run(false)}>
          Mark as not done
        </button>
      </div>
    );
  }
  return (
    <div className="lesson-done">
      <button type="button" className="btn btn--primary btn--lg" disabled={pending} onClick={() => run(true)}>
        <Icon name="check" />
        {pending ? "Saving…" : nextHref ? "Done, take me to the next lesson" : "I've finished this lesson"}
      </button>
    </div>
  );
}
