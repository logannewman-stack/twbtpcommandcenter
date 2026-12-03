"use client";

import { useTransition } from "react";
import { setQuietWeek } from "@/app/actions/welcome";
import { Icon } from "./Icons";
import { toast } from "./Toaster";

/** Pause the Friday summary and alerts until Monday. Session reminders still come. */
export function QuietWeek({ quietUntilText }: { quietUntilText: string | null }) {
  const [pending, start] = useTransition();
  if (quietUntilText) {
    return (
      <div className="quiet-on" role="status">
        <Icon name="moon" />
        <span>Quiet until {quietUntilText}. Rest well.</span>
        <button
          type="button"
          className="link-btn"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setQuietWeek(false);
              toast("Welcome back. Emails are on again.");
            })
          }
        >
          Turn it off
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="quiet-btn"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await setQuietWeek(true);
          toast("Quiet week is on. See you Monday.");
        })
      }
      title="Pauses the Friday summary and alerts until Monday. Session reminders still come."
    >
      <Icon name="moon" />
      Take a quiet week
    </button>
  );
}
