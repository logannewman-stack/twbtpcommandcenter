"use client";

import { useActionState, useEffect, useRef } from "react";
import { createReply, type PostState } from "@/app/actions/table";

export function ReplyComposer({ postId }: { postId: string }) {
  const [state, action, pending] = useActionState<PostState, FormData>(createReply, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="stack-sm">
      <input type="hidden" name="post_id" value={postId} />
      <label className="field">
        <span>Your reply</span>
        <textarea name="body" required maxLength={5000} rows={3} placeholder="Write it the way you'd say it to a friend." />
      </label>
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Reply"}
        </button>
        <span className="small" aria-live="polite">
          {state.error ?? ""}
        </span>
      </div>
    </form>
  );
}
