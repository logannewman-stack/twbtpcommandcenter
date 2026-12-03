"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { deleteNote, saveNote, type NoteState } from "@/app/actions/member";

type Note = { id: string; monthName: string; body: string; shared_with_leah: boolean };

export function Notes({ notes, readOnly }: { notes: Note[]; readOnly?: boolean }) {
  const [state, action, pending] = useActionState<NoteState, FormData>(saveNote, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [, start] = useTransition();
  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state]);

  return (
    <div className="stack-sm">
      {!readOnly && (
        <form ref={formRef} action={action} className="stack-sm">
          <label className="field">
            <span className="sr-only">A new note</span>
            <textarea name="body" placeholder="What's on your heart this month?" rows={4} />
          </label>
          <label className="check">
            <input type="checkbox" name="shared" />
            <span>Share this note with Leah before our next session</span>
          </label>
          <div className="row">
            <button className="btn btn--primary" type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save my note"}
            </button>
            <span className="small" aria-live="polite">
              {state.saved ? "Saved." : state.error ?? ""}
            </span>
          </div>
        </form>
      )}
      <p className="meta small" style={{ margin: 0 }}>
        Only you can see your notes unless you choose to share one.
      </p>
      {notes.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }} className="stack-sm">
          {notes.map((n) => (
            <li key={n.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              {editing === n.id ? (
                <form action={action} onSubmit={() => setEditing(null)} className="stack-sm">
                  <input type="hidden" name="id" value={n.id} />
                  <textarea name="body" defaultValue={n.body} rows={4} aria-label={`Edit your ${n.monthName} note`} />
                  <label className="check">
                    <input type="checkbox" name="shared" defaultChecked={n.shared_with_leah} />
                    <span>Share this note with Leah</span>
                  </label>
                  <div className="row">
                    <button className="btn btn--primary btn--small" type="submit">
                      Save
                    </button>
                    <button className="btn btn--small" type="button" onClick={() => setEditing(null)}>
                      Never mind
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="label" style={{ marginBottom: 4 }}>
                    {n.monthName}
                    {n.shared_with_leah ? " · Shared with Leah" : ""}
                  </p>
                  <p style={{ whiteSpace: "pre-wrap", color: "var(--navy)" }}>{n.body}</p>
                  {!readOnly && (
                    <div className="row">
                      <button className="btn btn--small btn--quiet" type="button" onClick={() => setEditing(n.id)}>
                        Edit
                      </button>
                      <button
                        className="btn btn--small btn--quiet"
                        type="button"
                        onClick={() => confirm("Delete this note? This can't be undone.") && start(() => deleteNote(n.id))}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
