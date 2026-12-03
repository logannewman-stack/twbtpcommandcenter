"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icons";

/**
 * The join button appears 15 minutes before the session starts and stays until it ends.
 * Before then she sees a calm note instead of a button she can't use.
 */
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
      <a className="btn btn--gold btn--lg" href={link!} target="_blank" rel="noopener noreferrer">
        <Icon name="video" />
        Join the session
      </a>
    );
  }
  return (
    <p className="join-note">
      <Icon name="clock" />
      {link ? "Your join button appears right here 15 minutes before we begin." : "Leah will add the link before we gather."}
    </p>
  );
}
