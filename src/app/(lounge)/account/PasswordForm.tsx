"use client";

import { useActionState, useRef, useState } from "react";
import { changePassword, type PasswordState } from "@/app/actions/auth";
import { PASSWORD_MIN } from "@/lib/password-rules";
import { toast } from "@/components/Toaster";

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const [show, setShow] = useState(false);
  const [state, action, pending] = useActionState<PasswordState, FormData>(async (prev, form) => {
    const result = await changePassword(prev, form);
    if (result.ok) {
      ref.current?.reset();
      toast(result.message ?? "Saved.");
    }
    return result;
  }, {});
  return (
    <form ref={ref} action={action} className="stack-sm">
      {hasPassword && (
        <label className="field">
          <span>Current password</span>
          <input type={show ? "text" : "password"} name="current" autoComplete="current-password" required />
        </label>
      )}
      <label className="field">
        <span>New password</span>
        <small>At least {PASSWORD_MIN} characters.</small>
        <input type={show ? "text" : "password"} name="password" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      </label>
      <label className="field">
        <span>Type it once more</span>
        <input type={show ? "text" : "password"} name="confirm" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      </label>
      <label className="check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show what I type
      </label>
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save my password"}
        </button>
      </div>
    </form>
  );
}
