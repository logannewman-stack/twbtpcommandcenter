"use client";

import { useActionState } from "react";
import { sendMemberNote, type NoteResult } from "@/app/actions/table";

export function SendNote({ toId, toName }: { toId: string; toName: string }) {
  const [state, action, pending] = useActionState<NoteResult, FormData>(sendMemberNote, {});
  if (state.sent) return <p role="status">Sent. {toName} will love hearing from you.</p>;
  return (
    <form action={action} className="stack-sm">
      <input type="hidden" name="to" value={toId} />
      <label className="field">
        <span className="sr-only">Your note to {toName}</span>
        <textarea name="body" required maxLength={2000} placeholder={`Write to ${toName}…`} rows={4} />
      </label>
      {state.error && <p className="notice" role="alert">{state.error}</p>}
      <button className="btn btn--primary" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send my note"}
      </button>
    </form>
  );
}
