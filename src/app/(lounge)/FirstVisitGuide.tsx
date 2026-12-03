"use client";

import Link from "next/link";
import { useTransition } from "react";
import { dismissGuide } from "@/app/actions/welcome";
import { CalendarButton } from "@/components/CalendarButton";

type Links = Parameters<typeof CalendarButton>[0]["links"];

/** Three cards for her first visit. She can skip them. */
export function FirstVisitGuide({ calendarLinks }: { calendarLinks: Links }) {
  const [pending, start] = useTransition();
  return (
    <section aria-labelledby="first-steps" className="stack-sm">
      <div className="row-between">
        <p className="label" id="first-steps" style={{ margin: 0 }}>
          Three easy first steps
        </p>
        <button type="button" className="btn btn--small btn--quiet" disabled={pending} onClick={() => start(() => dismissGuide())}>
          Skip these
        </button>
      </div>
      <div className="grid grid-3">
        <div className="card stack-sm">
          <h2 className="card-title">Add the year to your calendar</h2>
          <p className="small">Every Friday session, each month&apos;s theme and our day at Pier Sixty-Six. It keeps itself up to date.</p>
          <CalendarButton links={calendarLinks} label="Add it now" variant="primary" />
        </div>
        <div className="card stack-sm">
          <h2 className="card-title">Tell us about you</h2>
          <p className="small">Answer what you like in Get to Know Me and skip the rest. It&apos;s how the group starts meeting you.</p>
          <Link className="btn btn--primary" href="/me">
            Get to Know Me
          </Link>
        </div>
        <div className="card stack-sm">
          <h2 className="card-title">Meet the Library</h2>
          <p className="small">Every guide and tool for the year, ready to open or print. You won&apos;t use it all, and you&apos;re not supposed to.</p>
          <Link className="btn btn--primary" href="/library">
            Open the Library
          </Link>
        </div>
      </div>
    </section>
  );
}
