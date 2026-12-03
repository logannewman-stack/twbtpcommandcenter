"use client";

import { useActionState, useEffect, useOptimistic, useTransition } from "react";
import { saveOneAction, setCountMeIn, type ActionState } from "@/app/actions/bookclub";
import { toast } from "@/components/Toaster";

export function CountMeIn({ on, readOnly }: { on: boolean; readOnly?: boolean }) {
  const [value, setValue] = useOptimistic(on);
  const [, start] = useTransition();
  return (
    <label className="switch-row">
      <span>
        <strong>Count me in this month</strong>
        <span className="small">Totally optional. Change it anytime.</span>
      </span>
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
            toast(next ? "You're in. Happy reading." : "No problem. Your calendar stays light.");
          });
        }}
      />
    </label>
  );
}

export function OneActionForm({ action, told, share, readOnly }: { action: string; told: boolean; share: boolean; readOnly?: boolean }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveOneAction, {});
  useEffect(() => {
    if (state.ok) toast("Your one action is saved.");
  }, [state]);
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
        {state.error && (
          <span className="small" role="alert">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
