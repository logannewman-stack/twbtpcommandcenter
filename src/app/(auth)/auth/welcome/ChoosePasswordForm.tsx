"use client";

import { useActionState, useState } from "react";
import { choosePassword, type PasswordState } from "@/app/actions/auth";
import { PASSWORD_MIN } from "@/lib/password-rules";
import { Icon } from "@/components/Icons";

export function ChoosePasswordForm({ token, email, submit }: { token: string; email: string; submit: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(choosePassword, {});
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="stack-sm">
      <input type="hidden" name="token" value={token} />
      <label className="field">
        <span>Your username</span>
        <input type="email" name="username" value={email} autoComplete="username" readOnly className="input-readonly" />
      </label>
      <div className="field">
        <label htmlFor="new-password" className="field-label">
          Choose a password
        </label>
        <small id="new-password-hint">At least {PASSWORD_MIN} characters. A short phrase is easy to remember and hard to guess.</small>
        <span className="pw-field">
          <input
            id="new-password"
            type={show ? "text" : "password"}
            name="password"
            autoComplete="new-password"
            minLength={PASSWORD_MIN}
            required
            aria-describedby="new-password-hint"
          />
          <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls="new-password confirm-password">
            {show ? "Hide" : "Show"}
            <span className="sr-only"> password</span>
          </button>
        </span>
      </div>
      <label className="field">
        <span>Type it once more</span>
        <input id="confirm-password" type={show ? "text" : "password"} name="confirm" autoComplete="new-password" minLength={PASSWORD_MIN} required />
      </label>
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={pending}>
        {pending ? "Saving…" : submit}
        {!pending && <Icon name="arrow" className="arrow" />}
      </button>
    </form>
  );
}
