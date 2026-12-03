"use client";

import { useOptimistic, useTransition } from "react";
import { toggleReaction } from "@/app/actions/table";

/** A warm word, not a count: "I've been there · Maria, Tasha and you". */
export function ReactionButton({ type, id, label, names, mine, readOnly }: { type: "post" | "reply" | "wall"; id: string; label: string; names: string[]; mine: boolean; readOnly?: boolean }) {
  const [state, setState] = useOptimistic({ mine, names });
  const [, start] = useTransition();
  const sentence = (n: string[]) => (n.length <= 1 ? n[0] ?? "" : n.length === 2 ? `${n[0]} and ${n[1]}` : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);
  return (
    <div className="row" style={{ gap: 10 }}>
      <button
        type="button"
        className="reaction-btn"
        aria-pressed={state.mine}
        disabled={readOnly}
        onClick={() =>
          start(async () => {
            setState((s) => (s.mine ? { mine: false, names: s.names.filter((x) => x !== "you") } : { mine: true, names: ["you", ...s.names] }));
            await toggleReaction(type, id);
          })
        }
      >
        {label}
      </button>
      {state.names.length > 0 && <span className="small">{sentence(state.names)}</span>}
    </div>
  );
}
