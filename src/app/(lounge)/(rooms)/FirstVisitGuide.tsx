"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { dismissGuide } from "@/app/actions/welcome";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";

type Links = { google: string; apple: string; outlook: string; office365: string; raw: string };
type Done = { calendar: boolean; profile: boolean; library: boolean };

/**
 * Three easy first steps. Each one checks itself off when she does it:
 * her calendar app fetches the feed, she answers anything in Get to Know Me,
 * she opens the Library. She can also set them aside.
 */
export function FirstVisitGuide({ calendarLinks, done }: { calendarLinks: Links; done: Done }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const panel = useId();
  const count = Number(done.calendar) + Number(done.profile) + Number(done.library);

  return (
    <section aria-labelledby="first-steps" className="first-steps">
      <div className="first-steps__head">
        <div>
          <p className="label" id="first-steps" style={{ margin: 0 }}>
            Three easy first steps
          </p>
          <p className="small" style={{ margin: "4px 0 0" }}>
            {count === 0 ? "Each one takes a minute or two." : `${count} of 3 done. Each one checks itself off.`}
          </p>
        </div>
        <div className="first-steps__meter">
          <div className="progress" role="progressbar" aria-label="First steps" aria-valuemin={0} aria-valuemax={3} aria-valuenow={count}>
            <i style={{ width: `${(count / 3) * 100}%` }} />
          </div>
          <span className="row" style={{ gap: 14 }}>
            <Link className="link-btn" href="/?tour=1">
              Take a quick tour
            </Link>
            <button type="button" className="link-btn" disabled={pending} onClick={() => start(() => dismissGuide())}>
              Set these aside
            </button>
          </span>
        </div>
      </div>

      <div className="steps">
        <button type="button" className="step" data-done={done.calendar} aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
          <span className="num" aria-hidden="true">
            {done.calendar ? <Icon name="check" /> : "1"}
          </span>
          <span className="step-text">
            <strong>Add the year to your calendar</strong>
            <span className="step-sub">{done.calendar ? "Done. Your calendar keeps itself up to date." : "Every Friday session, each month's theme and our day at Pier Sixty-Six."}</span>
          </span>
          <Icon name={open ? "close" : "plus"} className="step-go" />
        </button>
        <Link className="step" data-done={done.profile} href="/me">
          <span className="num" aria-hidden="true">
            {done.profile ? <Icon name="check" /> : "2"}
          </span>
          <span className="step-text">
            <strong>Tell us about you</strong>
            <span className="step-sub">{done.profile ? "Done. Add more whenever you like." : "Answer what you like in Get to Know Me and skip the rest."}</span>
          </span>
          <Icon name="arrow" className="step-go" />
        </Link>
        <Link className="step" data-done={done.library} href="/library">
          <span className="num" aria-hidden="true">
            {done.library ? <Icon name="check" /> : "3"}
          </span>
          <span className="step-text">
            <strong>Meet the Library</strong>
            <span className="step-sub">{done.library ? "Done. It's there whenever you need it." : "Every guide and tool for the year. You won't use it all, and you're not supposed to."}</span>
          </span>
          <Icon name="arrow" className="step-go" />
        </Link>
      </div>

      {open && (
        <div id={panel} className="calendar-panel">
          <p className="small" style={{ margin: 0 }}>
            Pick your calendar. Subscribe once and any change Leah makes shows up on its own.
          </p>
          <div className="row">
            <a className="btn btn--small" href={calendarLinks.google} target="_blank" rel="noopener noreferrer">
              Google Calendar
            </a>
            <a className="btn btn--small" href={calendarLinks.apple}>
              Apple Calendar
            </a>
            <a className="btn btn--small" href={calendarLinks.outlook} target="_blank" rel="noopener noreferrer">
              Outlook
            </a>
            <a className="btn btn--small" href={calendarLinks.office365} target="_blank" rel="noopener noreferrer">
              Outlook for work
            </a>
            <button
              type="button"
              className="link-btn"
              onClick={async () => {
                await navigator.clipboard.writeText(calendarLinks.raw);
                toast("Calendar link copied");
              }}
            >
              Copy the link for another app
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
