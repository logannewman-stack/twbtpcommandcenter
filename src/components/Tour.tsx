"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { markTourSeen } from "@/app/actions/tour";
import type { TourStop } from "@/lib/tour";
import { Icon } from "./Icons";

/**
 * The walkthrough. It opens by itself on her first visit (and anytime from a link with ?tour=1).
 * Each stop opens its room behind the card, so she sees the real room while she reads about it.
 * Finishing, skipping or pressing Escape all set it aside for good; she can take it again later.
 */
export function Tour({ stops, autoOpen }: { stops: TourStop[]; autoOpen: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const saved = useRef(false);
  const asked = params.get("tour") === "1";

  const go = useCallback(
    (i: number) => {
      setAt(i);
      const href = stops[i]?.href;
      if (href && href !== pathname) router.push(href, { scroll: true });
    },
    [stops, pathname, router],
  );

  // Open on her first visit (once), or whenever a "Take the tour" link asks.
  const autoDone = useRef(false);
  useEffect(() => {
    if (!stops.length) return;
    if (asked) {
      autoDone.current = true;
      setOpen(true);
      setAt(0);
      router.replace(pathname, { scroll: false });
    } else if (autoOpen && !autoDone.current && !saved.current) {
      autoDone.current = true;
      setOpen(true);
      setAt(0);
    }
    // Only when the page first loads or a link asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const finish = useCallback(
    (home: boolean) => {
      setOpen(false);
      if (!saved.current) {
        saved.current = true;
        void markTourSeen();
      }
      if (home && stops[0] && pathname !== stops[0].href) router.push(stops[0].href);
    },
    [pathname, router, stops],
  );

  if (!stops.length) return null;
  const stop = stops[Math.min(at, stops.length - 1)];
  const last = at >= stops.length - 1;

  return (
    <dialog
      ref={dialog}
      className="tour"
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
    >
      {open && (
        <div className="tour-card">
          <div className="tour-top">
            <span className="tour-icon" aria-hidden="true">
              <Icon name={stop.icon} />
            </span>
            <button type="button" className="tour-skip" onClick={() => finish(false)}>
              {last ? "Close" : "Skip the tour"}
            </button>
          </div>
          <p className="label tour-count" aria-live="polite">
            {at === 0 ? "A quick look around" : `${at} of ${stops.length - 1}`}
          </p>
          <h2 className="tour-title" id={title}>
            {stop.title}
          </h2>
          <p className="tour-body">{stop.body}</p>
          <div className="tour-foot">
            <div className="tour-dots" aria-hidden="true">
              {stops.map((s, i) => (
                <i key={s.key} data-on={i === at} />
              ))}
            </div>
            <div className="tour-buttons">
              {at > 0 && (
                <button type="button" className="btn btn--small btn--quiet" onClick={() => go(at - 1)}>
                  Back
                </button>
              )}
              {last ? (
                <button type="button" className="btn btn--primary" onClick={() => finish(true)} autoFocus>
                  Start here
                </button>
              ) : (
                <button type="button" className="btn btn--primary" onClick={() => go(at + 1)} autoFocus>
                  {at === 0 ? "Show me around" : "Next"}
                  <Icon name="arrow" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
