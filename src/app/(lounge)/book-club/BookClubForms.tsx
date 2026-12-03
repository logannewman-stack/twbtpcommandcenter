"use client";

import { useActionState, useOptimistic, useTransition } from "react";
import { saveOneAction, setCountMeIn, type ActionState } from "@/app/actions/bookclub";

export function CountMeIn({ on, readOnly }: { on: boolean; readOnly?: boolean }) {
  const [value, setValue] = useOptimistic(on);
  const [, start] = useTransition();
  return (
    <label className="check" style={{ padding: 0 }}>
      <input
        type="checkbox"
        role="switch"
        checked={value}
        disabled={readOnly}
        onChange={(e) => {
          const next = e.target.checked;
          start(async () => {
            setValue(next);
            await setCountMeIn(next);
          });
        }}
      />
      <span style={{ fontWeight: 600 }}>Count me in this month</span>
    </label>
  );
}

export function OneActionForm({ action, told, share, readOnly }: { action: string; told: boolean; share: boolean; readOnly?: boolean }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveOneAction, {});
  return (
    <form action={formAction} className="stack-sm">
      <label className="field">
        <span className="sr-only">My one action from this book</span>
        <input type="text" name="one_action" defaultValue={action} placeholder="One thing I'll try this month…" maxLength={400} disabled={readOnly} />
      </label>
      <label className="check">
        <input type="checkbox" name="told_someone" defaultChecked={told} disabled={readOnly} />
        <span>I told someone my one action</span>
      </label>
      <label className="check">
        <input type="checkbox" name="share_action" defaultChecked={share} disabled={readOnly} />
        <span>Share it on the action board</span>
      </label>
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending || readOnly}>
          {pending ? "Saving…" : "Save my one action"}
        </button>
        <span className="small" aria-live="polite">
          {state.ok ? "Saved." : state.error ?? ""}
        </span>
      </div>
    </form>
  );
}
