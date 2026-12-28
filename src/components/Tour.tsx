"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { tourLater, tourTaken } from "@/app/actions/tour";
import type { TourOffer, TourStop } from "@/lib/tour";
import { Icon } from "./Icons";

type Words = { title: string; body: string; where: string };

/**
 * The tour. As the page opens, anyone who has never taken it is asked whether she'd like to
 * (`offer`): at her first sign in, and again on a later visit if she said not now or closed it
 * before the end. A "Take the tour" link (?tour=1) opens it anytime. Each stop opens its room
 * behind the card and lists what she can do there. Reaching the last stop is what counts as
 * having taken it; anything short of that sets the offer aside for a few days.
 */
export function Tour({ stops, offer, words }: { stops: TourStop[]; offer: TourOffer; words: Words }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [mode, setMode] = useState<"closed" | "offer" | "tour">("closed");
  const [at, setAt] = useState(0);
  // Whether this opening was ours (the offer) rather than hers (a link), and what has been saved.
  const offered = useRef(false);
  const taken = useRef(false);
  const later = useRef(false);
  const asked = params.get("tour") === "1";
  const lastAt = stops.length - 1;

  const go = useCallback(
    (i: number) => {
      setAt(i);
      const href = stops[i]?.href;
      if (href && href !== pathname) router.push(href, { scroll: true });
      if (i >= lastAt && !taken.current) {
        taken.current = true;
        void tourTaken();
      }
    },
    [stops, pathname, router, lastAt],
  );

  // Ask once as the page first loads, or open whenever a "Take the tour" link asks.
  const autoDone = useRef(false);
  useEffect(() => {
    if (!stops.length) return;
    if (asked) {
      autoDone.current = true;
      offered.current = false;
      setMode("tour");
      setAt(0);
      router.replace(pathname, { scroll: false });
    } else if (offer && !autoDone.current && !taken.current && !later.current) {
      autoDone.current = true;
      offered.current = true;
      setMode("offer");
    }
    // Only when the page first loads or a link asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const open = mode !== "closed";
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  /** Not now, Close the tour, or Escape: if we were the ones who asked, ask again another day. */
  const setAside = useCallback(() => {
    setMode("closed");
    if (offered.current && !taken.current && !later.current) {
      later.current = true;
      void tourLater();
    }
  }, []);

  const finish = useCallback(() => {
    setMode("closed");
    if (stops[0] && pathname !== stops[0].href) router.push(stops[0].href);
  }, [pathname, router, stops]);

  if (!stops.length) return null;
  const stop = stops[Math.min(at, lastAt)];
  const last = at >= lastAt;

  return (
    <dialog
      ref={dialog}
      className="tour"
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        setAside();
      }}
    >
      {mode === "offer" && (
        <div className="tour-card">
          <div className="tour-top">
            <span className="tour-icon" aria-hidden="true">
              <Icon name="spark" />
            </span>
          </div>
          <p className="label tour-count">A tour of every room</p>
          <h2 className="tour-title" id={title}>
            {words.title}
          </h2>
          <p className="tour-body">{words.body}</p>
          <p className="tour-note">It&apos;s in {words.where} whenever you&apos;d like it.</p>
          <div className="tour-foot tour-foot--offer">
            <button type="button" className="btn btn--quiet" onClick={setAside}>
              Not now
            </button>
            <button
              type="button"
              className="btn btn--primary"
              autoFocus
              onClick={() => {
                setMode("tour");
                // She has just been greeted, so start at the first room.
                go(Math.min(1, lastAt));
              }}
            >
              Yes, show me around
              <Icon name="arrow" />
            </button>
          </div>
        </div>
      )}
      {mode === "tour" && (
        <div className="tour-card">
          <div className="tour-top">
            <span className="tour-icon" aria-hidden="true">
              <Icon name={stop.icon} />
            </span>
            <button type="button" className="tour-skip" onClick={setAside}>
              {last ? "Close" : "Close the tour"}
            </button>
          </div>
          <p className="label tour-count" aria-live="polite">
            {at === 0 ? "A look around" : `${at} of ${lastAt}`}
          </p>
          <h2 className="tour-title" id={title}>
            {stop.title}
          </h2>
          <p className="tour-body">{stop.body}</p>
          {stop.points && stop.points.length > 0 && (
            <ul className="tour-points">
              {stop.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="tour-foot">
            {/* One dot for each stop that is counted above, so the greeting (stop 0) has none. */}
            <div className="tour-dots" aria-hidden="true">
              {at > 0 && stops.slice(1).map((s, i) => <i key={s.key} data-on={i + 1 === at} />)}
            </div>
            <div className="tour-buttons">
              {at > 0 && (
                <button type="button" className="btn btn--small btn--quiet" onClick={() => go(at - 1)}>
                  Back
                </button>
              )}
              {last ? (
                <button type="button" className="btn btn--primary" onClick={finish} autoFocus>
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
