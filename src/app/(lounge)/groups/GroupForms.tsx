"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { postInGroup, removeFromGroupTable, replyInGroup, type GroupPostState } from "@/app/actions/groups";
import { toast } from "@/components/Toaster";

/** One quiet prompt that opens into a full composer when she starts writing. */
export function GroupComposer({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [state, action, pending] = useActionState<GroupPostState, FormData>(postInGroup, {});
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setOpen(false);
      toast(`Shared with ${groupName}.`);
    }
  }, [state, groupName]);
  return (
    <form ref={ref} action={action} className="card composer" data-open={open} aria-labelledby="group-composer">
      <h2 className="composer-prompt" id="group-composer">
        What would you like to bring to the group?
      </h2>
      <input type="hidden" name="group_id" value={groupId} />
      <label className="field">
        <span className="sr-only">Your post</span>
        <textarea
          name="body"
          required
          maxLength={5000}
          rows={open ? 5 : 2}
          placeholder="A question, a win, something you're working through."
          onFocus={() => setOpen(true)}
        />
      </label>
      <div className="row" hidden={!open}>
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Sharing…" : "Share with the group"}
        </button>
        <span className="small" role="status">
          {state.error ?? ""}
        </span>
      </div>
    </form>
  );
}

export function GroupReplyForm({ postId, to }: { postId: string; to: string }) {
  const [state, action, pending] = useActionState<GroupPostState, FormData>(replyInGroup, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      ref.current?.closest("details")?.removeAttribute("open");
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="stack-sm">
      <input type="hidden" name="post_id" value={postId} />
      <label className="field">
        <span>Your reply to {to}</span>
        <textarea name="body" required maxLength={5000} rows={3} placeholder="Write it the way you'd say it to a friend." />
      </label>
      <div className="row">
        <button className="btn btn--primary btn--small" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Reply"}
        </button>
        <span className="small" role="status">
          {state.error ?? ""}
        </span>
      </div>
    </form>
  );
}

export function TakeDown({ kind, id, label }: { kind: "post" | "reply"; id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn--small btn--quiet"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(kind === "post" ? "Take this post down? Its replies go with it." : "Take this reply down?")) return;
        start(async () => {
          const r = await removeFromGroupTable(kind, id);
          toast(r.error ?? r.message ?? "Done.");
        });
      }}
    >
      {pending ? "One moment…" : label}
    </button>
  );
}
