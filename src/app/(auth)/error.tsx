"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AuthCenter } from "./AuthFrame";

// If the sign in, join or password pages ever fail to load, she sees this and not a blank page.
export default function AuthError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <AuthCenter>
      <div className="stack-sm" role="alert">
        <h1 className="card-title">Something didn&apos;t load the way it should.</h1>
        <p style={{ margin: 0 }}>It&apos;s not you, and your link still works. Try again in a moment. If it keeps happening, reply to your invitation and Leah will help.</p>
        <button className="btn btn--primary btn--lg btn--block" type="button" onClick={reset}>
          Try again
        </button>
        <Link className="btn btn--lg btn--block" href="/login">
          Go to sign in
        </Link>
      </div>
    </AuthCenter>
  );
}
