"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icons";

/**
 * The join button appears 15 minutes before the session starts and stays until it ends.
 * Before then she sees a calm note instead of a button she can't use. If the link still isn't in
 * by then, the page looks for it every half minute, so it appears without her doing anything.
 */
export function JoinButton({ startsAt, minutes, link }: { startsAt: string; minutes: number; link: string | null }) {
  const start = new Date(startsAt).getTime();
  const end = start + minutes * 60_000;
  const [t, setT] = useState<number | null>(null);
  const router = useRouter();
  useEffect(() => {
    const open = (at: number) => at >= start - 15 * 60_000 && at <= end;
    setT(Date.now());
    const id = setInterval(() => {
      const at = Date.now();
      setT(at);
      if (!link && open(at) && document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [start, end, link, router]);
  const live = t !== null && t >= start - 15 * 60_000 && t <= end;
  if (live && link) {
    return (
      <a className="btn btn--gold btn--lg" href={link} target="_blank" rel="noopener noreferrer">
        <Icon name="video" />
        Join the session
      </a>
    );
  }
  return (
    <p className="join-note">
      <Icon name="clock" />
      {link
        ? "Your join button appears right here 15 minutes before we begin."
        : live
          ? "Your join button appears right here the moment Leah adds the link."
          : "Leah will add the link before we gather."}
    </p>
  );
}
