"use client";

import { useActionState } from "react";
import { signInWithPreviewPass } from "@/app/actions/auth";
import { Icon } from "@/components/Icons";

export function PassForm() {
  const [state, action, pending] = useActionState<{ error?: string }, FormData>(signInWithPreviewPass, {});
  return (
    <form action={action} className="stack-sm">
      <h2 className="card-title">Preview access.</h2>
      <p style={{ margin: "0 0 8px" }}>For Leah and her team while the Lounge is being set up. Use your email and the preview pass.</p>
      <label className="field">
        <span>Your email</span>
        <input type="email" name="email" autoComplete="email" required inputMode="email" />
      </label>
      <label className="field">
        <span>Preview pass</span>
        <input type="password" name="pass" autoComplete="current-password" required />
      </label>
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={pending}>
        {pending ? "Opening the door…" : "Come on in"}
        {!pending && <Icon name="arrow" className="arrow" />}
      </button>
    </form>
  );
}
