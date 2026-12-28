"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { addWallItem, type WallState } from "@/app/actions/wall";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";

type Cap = { key: string; label: string };

export function AddToWall({ capacities, initialKind }: { capacities: Cap[]; initialKind: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(initialKind);
  const [state, action, pending] = useActionState<WallState, FormData>(addWallItem, {});
  const router = useRouter();
  const handled = useRef(state);
  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (!state.ok) return;
    setOpen(false);
    toast("Added to the Wall. Look at you.");
    // Added from another tab: take her to the one it went to, so she sees it there.
    if (state.kind && state.kind !== initialKind) router.push(state.kind === "vision" ? "/wall" : `/wall?tab=${state.kind}`, { scroll: false });
  }, [state, initialKind, router]);
  useEffect(() => setKind(initialKind), [initialKind]);
  if (!open) {
    return (
      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => setOpen(true)} aria-expanded={false}>
          <Icon name="plus" />
          Add to the Celebration Wall
        </button>
      </div>
    );
  }
  return (
    <form action={action} className="card stack-sm add-wall" aria-labelledby="add-title">
      <h2 className="card-title" id="add-title" style={{ fontSize: 24 }}>
        What would you like to add?
      </h2>
      <div className="pills" role="radiogroup" aria-label="Kind">
        {[
          ["vision", "My vision board"],
          ["gratitude", "A gratitude"],
          ["progress", "A bit of progress"],
        ].map(([k, label]) => (
          <label key={k} className="pill file-pick" data-on={kind === k} style={{ cursor: "pointer" }}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
      {kind === "vision" && (
        <div className="form-grid form-grid-2">
          <label className="field">
            <span>A photo of your board</span>
            <small>Snap it with your phone. Under 10 MB.</small>
            <input type="file" name="photo" accept="image/*" required />
          </label>
          <label className="field">
            <span>Your word for 2027</span>
            <small>Optional</small>
            <input type="text" name="word" maxLength={40} placeholder="Peace, Brave, Steady…" />
          </label>
        </div>
      )}
      {kind === "gratitude" && (
        <label className="field">
          <span>One thing you&apos;re grateful for</span>
          <input type="text" name="body" maxLength={280} required placeholder="One line is plenty." />
        </label>
      )}
      {kind === "progress" && (
        <div className="form-grid form-grid-2">
          <label className="field">
            <span>Your small win</span>
            <input type="text" name="body" maxLength={500} required placeholder="Left the office by 5:30 twice this week." />
          </label>
          <label className="field">
            <span>The capacity it grew</span>
            <select name="capacity" required defaultValue="">
              <option value="" disabled>
                Choose one
              </option>
              {capacities.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add it"}
        </button>
        <button className="btn" type="button" onClick={() => setOpen(false)}>
          Never mind
        </button>
      </div>
    </form>
  );
}
