"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordLink, type PasswordState } from "@/app/actions/auth";
import { Icon } from "@/components/Icons";

export function ForgotForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(requestPasswordLink, {});
  if (state.sent) {
    return (
      <div className="stack-sm auth-sent" role="status">
        <span className="auth-icon" aria-hidden="true">
          <Icon name="mail" />
        </span>
        <h2 className="card-title">Check your email.</h2>
        <p style={{ margin: 0 }}>If that address has an account, a link to choose your password is on its way. It works once, for the next hour.</p>
        <p className="small" style={{ margin: 0 }}>
          Nothing yet? Look in your promotions or spam folder, or <Link href="/auth/forgot" className="link-quiet">try again</Link>.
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
      <h2 className="card-title">Choose a password.</h2>
      <p style={{ margin: "0 0 8px" }}>Forgot yours, or never chose one? Enter your email and we&apos;ll send a link to choose a new one.</p>
      <label className="field">
        <span>Your email</span>
        <input type="email" name="email" autoComplete="username" required inputMode="email" placeholder="you@yourpractice.com" />
      </label>
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a link"}
        {!pending && <Icon name="arrow" className="arrow" />}
      </button>
      <p className="small" style={{ margin: "6px 0 0", textAlign: "center" }}>
        <Link href="/login" className="link-quiet">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
