"use client";

import { useActionState, useEffect, useRef } from "react";
import { sendPrivateMessage, type LineState } from "@/app/actions/private";
import { toast } from "@/components/Toaster";

export function LineComposer({ memberId, to, readOnly }: { memberId?: string; to: string; readOnly?: boolean }) {
  const [state, action, pending] = useActionState<LineState, FormData>(sendPrivateMessage, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      toast(`Sent to ${to}.`);
    }
  }, [state, to]);
  if (readOnly) return <p className="meta">Your year has wrapped, so your line is here to read.</p>;
  return (
    <form ref={ref} action={action} className="composer-line">
      {memberId && <input type="hidden" name="member_id" value={memberId} />}
      <label className="sr-only" htmlFor="line-body">
        Your note to {to}
      </label>
      <textarea
        id="line-body"
        name="body"
        rows={3}
        required
        maxLength={4000}
        placeholder={`Write to ${to}…`}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="row-between">
        <span className="meta small">{state.error ?? "Only you and " + to + " can read this."}</span>
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
    </form>
  );
}
