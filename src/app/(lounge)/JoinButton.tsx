"use client";

import { useEffect, useState } from "react";

/** The join button goes live 15 minutes before the session starts. */
export function JoinButton({ startsAt, minutes, link }: { startsAt: string; minutes: number; link: string | null }) {
  const start = new Date(startsAt).getTime();
  const [t, setT] = useState<number | null>(null);
  useEffect(() => {
    setT(Date.now());
    const id = setInterval(() => setT(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const live = t !== null && link && t >= start - 15 * 60_000 && t <= start + minutes * 60_000;
  if (live) {
    return (
      <a className="btn btn--primary" href={link!} target="_blank" rel="noopener noreferrer">
        Join the session
      </a>
    );
  }
  return (
    <div className="stack-sm" style={{ gap: 4 }}>
      <span className="btn btn--primary" aria-disabled="true" role="link" tabIndex={0} aria-describedby="join-hint">
        Join the session
      </span>
      <span id="join-hint" className="meta small">
        {link ? "The link opens 15 minutes before we start." : "Leah will add the link before we gather."}
      </span>
    </div>
  );
}
