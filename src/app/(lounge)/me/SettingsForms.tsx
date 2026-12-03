"use client";

import { useActionState, useTransition } from "react";
import { removePhoto, saveSettings, uploadPhoto, type FormState } from "@/app/actions/profile";

export function PhotoForm({ hasPhoto }: { hasPhoto: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(uploadPhoto, {});
  const [removing, start] = useTransition();
  return (
    <form action={action} className="stack-sm">
      <label className="field">
        <span>Your photo</span>
        <small>A friendly face helps the group put a name to you. Under 10 MB.</small>
        <input type="file" name="photo" accept="image/*" required />
      </label>
      <div className="row">
        <button className="btn btn--primary btn--small" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save my photo"}
        </button>
        {hasPhoto && (
          <button className="btn btn--small btn--quiet" type="button" disabled={removing} onClick={() => start(() => removePhoto())}>
            Remove my photo
          </button>
        )}
        <span className="small" aria-live="polite">
          {state.ok ? "Saved." : state.error ?? ""}
        </span>
      </div>
    </form>
  );
}

type Settings = { friday_summary: boolean; session_reminder: boolean; replies: boolean; buddy: boolean; blueprint: boolean };

export function NotificationForm({ email, settings, timeZone, zones }: { email: string; settings: Settings; timeZone: string; zones: { tz: string; label: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, {});
  const boxes: [keyof Settings, string, string][] = [
    ["friday_summary", "The Friday summary", "One email on Friday morning with what's new and what's coming."],
    ["session_reminder", "Session reminders", "The day before each session, with the join link."],
    ["replies", "Replies to my posts", "At most once an hour."],
    ["buddy", "Notes from my Becoming Buddy", ""],
    ["blueprint", "When my Blueprint is ready", ""],
  ];
  return (
    <form action={action} className="stack-sm">
      <fieldset className="stack-sm">
        <legend className="field-label">Emails I&apos;d like</legend>
        {boxes.map(([k, label, hint]) => (
          <label key={k} className="check">
            <input type="checkbox" name={k} defaultChecked={settings[k]} />
            <span>
              {label}
              {hint && (
                <>
                  <br />
                  <small className="hint">{hint}</small>
                </>
              )}
            </span>
          </label>
        ))}
        <p className="hint" style={{ margin: 0 }}>
          Sign in links and account emails always come through.
        </p>
      </fieldset>
      <label className="field">
        <span>My time zone</span>
        <small>Session times show in your time zone everywhere in the Lounge.</small>
        <select name="time_zone" defaultValue={timeZone}>
          {zones.map((z) => (
            <option key={z.tz} value={z.tz}>
              {z.label}
            </option>
          ))}
        </select>
      </label>
      <div className="form-grid form-grid-2">
        <label className="field">
          <span>My email</span>
          <input type="email" name="email" defaultValue={email} autoComplete="email" />
        </label>
        <label className="field">
          <span>Type it once more if you changed it</span>
          <input type="email" name="email_confirm" autoComplete="off" />
        </label>
      </div>
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save my settings"}
        </button>
        <span className="small" aria-live="polite">
          {state.ok ? "Saved." : state.error ?? ""}
        </span>
      </div>
    </form>
  );
}
