"use client";

import { useActionState } from "react";
import { requestSignInLink, type LoginState } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestSignInLink, {});
  if (state.sent) {
    return (
      <div className="stack-sm" role="status">
        <h2 className="card-title">Check your email.</h2>
        <p>If that address is on our list, a sign in link is on its way. It works once, for the next 15 minutes.</p>
        {state.devLink && (
          <p className="notice small">
            Local preview only: <a href={state.devLink}>use this link</a>
          </p>
        )}
      </div>
    );
  }
  return (
    <form action={action} className="stack-sm">
      <label className="field">
        <span>Your email</span>
        <input type="email" name="email" autoComplete="email" required inputMode="email" />
      </label>
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign in link"}
      </button>
    </form>
  );
}
