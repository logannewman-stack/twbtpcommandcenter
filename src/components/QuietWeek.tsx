"use client";

import { useTransition } from "react";
import { setQuietWeek } from "@/app/actions/welcome";

export function QuietWeek({ quietUntilText }: { quietUntilText: string | null }) {
  const [pending, start] = useTransition();
  if (quietUntilText) {
    return (
      <div className="row" role="status">
        <span className="small">Quiet until {quietUntilText}. Rest well.</span>
        <button type="button" className="btn btn--small btn--quiet" disabled={pending} onClick={() => start(() => setQuietWeek(false))}>
          Turn quiet week off
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="btn btn--small"
      disabled={pending}
      onClick={() => start(() => setQuietWeek(true))}
      title="Pauses the Friday summary and alerts until Monday. Session reminders still come."
    >
      Take a quiet week
    </button>
  );
}
