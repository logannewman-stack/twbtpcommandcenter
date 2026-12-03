"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { completeSignIn } from "@/app/actions/auth";

export function VerifyForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(completeSignIn, {});
  const formRef = useRef<HTMLFormElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    if (token && !submitted.current) {
      submitted.current = true;
      formRef.current?.requestSubmit();
    }
  }, [token]);

  if (state.error || !token) {
    return (
      <div className="stack-sm" role="alert">
        <h1 className="card-title">Let&apos;s get you a fresh link.</h1>
        <p>{state.error ?? "This link is missing a piece."} Sign in links work once, for 15 minutes.</p>
        <Link className="btn btn--primary btn--lg btn--block" href="/login">
          Email me a new link
        </Link>
      </div>
    );
  }
  return (
    <form ref={formRef} action={action} className="stack-sm">
      <h1 className="card-title">Welcome in.</h1>
      <input type="hidden" name="token" value={token} />
      <p style={{ margin: 0 }}>We&apos;re opening the door for you now.</p>
      <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={pending}>
        {pending ? "Opening the door…" : "Come on in"}
      </button>
    </form>
  );
}
