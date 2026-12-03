"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function RoomError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="stack">
      <section className="card" style={{ maxWidth: 620 }}>
        <p className="label">One moment</p>
        <h1 className="card-title">Something didn&apos;t load the way it should.</h1>
        <p style={{ marginTop: 10 }}>It&apos;s not you. Try again, and if it keeps happening, let Leah know.</p>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn btn--primary" type="button" onClick={reset}>
            Try again
          </button>
          <Link className="btn" href="/">
            Back to Welcome
          </Link>
        </div>
      </section>
    </div>
  );
}
