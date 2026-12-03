"use client";

import { useState, useTransition } from "react";
import { deletePost, deleteReply, editPost, editReply, moderatePost, moderateReply } from "@/app/actions/table";

export function OwnerActions({ kind, id, body, goBackOnDelete }: { kind: "post" | "reply"; id: string; body: string; goBackOnDelete?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(body);
  const [pending, start] = useTransition();
  if (editing) {
    return (
      <form
        className="stack-sm"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            await (kind === "post" ? editPost(id, value) : editReply(id, value));
            setEditing(false);
          });
        }}
      >
        <textarea value={value} onChange={(e) => setValue(e.target.value)} aria-label="Edit your words" rows={4} />
        <div className="row">
          <button className="btn btn--primary btn--small" type="submit" disabled={pending}>
            Save
          </button>
          <button className="btn btn--small" type="button" onClick={() => (setValue(body), setEditing(false))}>
            Never mind
          </button>
        </div>
      </form>
    );
  }
  return (
    <span className="row" style={{ gap: 4 }}>
      <button className="btn btn--quiet btn--small" type="button" onClick={() => setEditing(true)}>
        Edit
      </button>
      <button
        className="btn btn--quiet btn--small"
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(kind === "post" ? "Delete this post and its replies?" : "Delete this reply?")) return;
          start(() => (kind === "post" ? deletePost(id, goBackOnDelete) : deleteReply(id)));
        }}
      >
        Delete
      </button>
    </span>
  );
}

export function ModActions({ kind, id, pinned, hidden }: { kind: "post" | "reply"; id: string; pinned?: boolean; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <span className="row" style={{ gap: 4 }} aria-label="Leah's tools">
      {kind === "post" && (
        <button className="btn btn--quiet btn--small" type="button" disabled={pending} onClick={() => start(() => moderatePost(id, pinned ? "unpin" : "pin"))}>
          {pinned ? "Unpin" : "Pin"}
        </button>
      )}
      <button
        className="btn btn--quiet btn--small"
        type="button"
        disabled={pending}
        onClick={() => start(() => (kind === "post" ? moderatePost(id, hidden ? "show" : "hide") : moderateReply(id, hidden ? "show" : "hide")))}
      >
        {hidden ? "Show again" : "Hide"}
      </button>
      <button
        className="btn btn--quiet btn--small"
        type="button"
        disabled={pending}
        onClick={() => confirm("Remove this for good?") && start(() => (kind === "post" ? deletePost(id) : deleteReply(id)))}
      >
        Remove
      </button>
    </span>
  );
}
