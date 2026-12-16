"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import { signInWithPassword, type PasswordState } from "@/app/actions/auth";
import { Icon } from "@/components/Icons";
import { PasswordInput } from "@/components/PasswordInput";

export function LoginForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(signInWithPassword, {});
  const [, start] = useTransition();
  return (
    <form
      className="stack-sm"
      // Sent by hand rather than as a form action, so a wrong password doesn't wipe the username too.
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const pw = form.elements.namedItem("password") as HTMLInputElement | null;
        if (pw) pw.value = "";
        start(() => action(data));
      }}
    >
      <h2 className="card-title">Come on in.</h2>
      <p style={{ margin: "0 0 8px" }}>Sign in with your username (your email) and your password.</p>
      <label className="field">
        <span>Username</span>
        <input type="email" name="email" autoComplete="username" required inputMode="email" placeholder="you@yourpractice.com" />
      </label>
      <PasswordInput label="Password" autoComplete="current-password" />
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={pending}>
        {pending ? "Opening the door…" : "Sign in"}
        {!pending && <Icon name="arrow" className="arrow" />}
      </button>
      <p className="small" style={{ margin: "6px 0 0", textAlign: "center" }}>
        <Link href="/auth/forgot" className="link-quiet">
          Forgot your password, or haven&apos;t chosen one yet?
        </Link>
      </p>
    </form>
  );
}
