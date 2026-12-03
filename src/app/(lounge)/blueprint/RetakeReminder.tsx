"use client";

import { useOptimistic, useTransition } from "react";
import { setRetakeReminder } from "@/app/actions/welcome";

export function RetakeReminder({ on, monthName, readOnly }: { on: boolean; monthName: string; readOnly?: boolean }) {
  const [value, setValue] = useOptimistic(on);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      className={`btn${value ? "" : " btn--primary"}`}
      aria-pressed={value}
      disabled={readOnly}
      onClick={() =>
        start(async () => {
          setValue(!value);
          await setRetakeReminder(!value);
        })
      }
    >
      {value ? `We'll remind you in ${monthName}` : `Remind me in ${monthName}`}
    </button>
  );
}
