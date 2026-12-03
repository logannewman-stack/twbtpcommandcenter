"use client";

import { useActionState } from "react";
import { requestSignInLink, type LoginState } from "@/app/actions/auth";
import { Icon } from "@/components/Icons";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestSignInLink, {});
  if (state.sent) {
    return (
      <div className="stack-sm auth-sent" role="status">
        <span className="auth-icon" aria-hidden="true">
          <Icon name="mail" />
        </span>
        <h2 className="card-title">Check your email.</h2>
        <p style={{ margin: 0 }}>If that address is on our list, a sign in link is on its way. It works once, for the next 15 minutes.</p>
        <p className="small" style={{ margin: 0 }}>
          Nothing yet? Look in your promotions or spam folder, or{" "}
          <a href="/lounge/login" className="link-quiet">
            try again
          </a>
          .
        </p>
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
      <h2 className="card-title">Come on in.</h2>
      <p style={{ margin: "0 0 8px" }}>No passwords to remember. Enter your email and we&apos;ll send a link that signs you in.</p>
      <label className="field">
        <span>Your email</span>
        <input type="email" name="email" autoComplete="email" required inputMode="email" placeholder="you@yourpractice.com" />
      </label>
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign in link"}
        {!pending && <Icon name="arrow" className="arrow" />}
      </button>
    </form>
  );
}
