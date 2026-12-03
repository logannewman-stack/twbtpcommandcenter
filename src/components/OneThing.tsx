"use client";

import { useOptimistic, useTransition } from "react";
import { chooseOneThing } from "@/app/actions/welcome";

type Choice = { key: string; title: string; line: string };

export function OneThing({ choices, chosen, readOnly }: { choices: Choice[]; chosen: string | null; readOnly?: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(chosen);
  const [, start] = useTransition();
  const picked = choices.find((c) => c.key === optimistic);
  return (
    <div className="stack-sm">
      <div className="choice-grid" role="group" aria-label="Your one thing this month">
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            className="choice"
            aria-pressed={optimistic === c.key}
            disabled={readOnly}
            onClick={() =>
              start(async () => {
                setOptimistic(c.key);
                await chooseOneThing(c.key);
              })
            }
          >
            <strong>{c.title}</strong>
            <span>{c.line}</span>
          </button>
        ))}
      </div>
      <p className="small" aria-live="polite" style={{ margin: 0 }}>
        {picked ? `Your one thing this month: ${picked.title}. Lovely choice.` : "Pick one. That's the whole assignment."}
      </p>
    </div>
  );
}
