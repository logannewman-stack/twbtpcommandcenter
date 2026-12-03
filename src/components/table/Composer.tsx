"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPost, type PostState } from "@/app/actions/table";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";

type Room = { key: string; name: string; prompt: string; hint: string };

/** One quiet prompt that opens into a full composer when she starts writing. */
export function Composer({ rooms, fixedRoom }: { rooms: Room[]; fixedRoom?: string }) {
  const [state, action, pending] = useActionState<PostState, FormData>(createPost, {});
  const [roomKey, setRoomKey] = useState(fixedRoom ?? "ask");
  const [fileName, setFileName] = useState("");
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const room = rooms.find((r) => r.key === roomKey) ?? rooms[0];
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setFileName("");
      setOpen(false);
      toast("Shared. Thank you for being real with us.");
    }
  }, [state]);
  return (
    <form ref={formRef} action={action} className="card composer" data-open={open} aria-labelledby="composer-title">
      <h2 className="composer-prompt" id="composer-title">
        {room.prompt}
      </h2>
      <label className="field">
        <span className="sr-only">Your post</span>
        <textarea
          name="body"
          required
          maxLength={5000}
          placeholder="Write it the way you'd say it to a friend."
          rows={open ? 5 : 2}
          onFocus={() => setOpen(true)}
        />
      </label>
      {fixedRoom ? (
        <input type="hidden" name="room" value={fixedRoom} />
      ) : (
        <fieldset className="room-picker" hidden={!open}>
          <legend className="small">Where does this belong?</legend>
          <div className="room-chips">
            {rooms.map((r) => (
              <label key={r.key} className="room-chip" data-room={r.key}>
                <input type="radio" name="room" value={r.key} checked={roomKey === r.key} onChange={() => setRoomKey(r.key)} />
                <span>{r.name}</span>
              </label>
            ))}
          </div>
          <p className="small meta" style={{ margin: "6px 0 0" }}>
            {room.hint}
          </p>
        </fieldset>
      )}
      <div className="composer-foot" hidden={!open}>
        <div className="row" style={{ gap: 6 }}>
          <label className="check composer-opt">
            <input type="checkbox" name="anonymous" />
            <span>Post without my name</span>
          </label>
          <label className="composer-opt file-pick">
            <Icon name="wall" />
            <span>{fileName ? fileName : "Add a photo"}</span>
            <input type="file" name="photo" accept="image/*" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
          </label>
        </div>
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Sharing…" : "Share with the Table"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="notice small" style={{ margin: 0 }}>
          {state.error}
        </p>
      )}
    </form>
  );
}
