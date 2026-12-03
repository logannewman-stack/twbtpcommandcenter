"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createPost, type PostState } from "@/app/actions/table";

type Room = { key: string; name: string; prompt: string; hint: string };

export function Composer({ rooms, fixedRoom }: { rooms: Room[]; fixedRoom?: string }) {
  const [state, action, pending] = useActionState<PostState, FormData>(createPost, {});
  const [roomKey, setRoomKey] = useState(fixedRoom ?? "ask");
  const [fileName, setFileName] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const room = rooms.find((r) => r.key === roomKey) ?? rooms[0];
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setFileName("");
    }
  }, [state]);
  return (
    <form ref={formRef} action={action} className="card stack-sm" aria-labelledby="composer-title">
      <h2 className="card-title" id="composer-title" style={{ fontSize: 24 }}>
        {room.prompt}
      </h2>
      {fixedRoom ? (
        <input type="hidden" name="room" value={fixedRoom} />
      ) : (
        <label className="field">
          <span>Room</span>
          <select name="room" value={roomKey} onChange={(e) => setRoomKey(e.target.value)}>
            {rooms.map((r) => (
              <option key={r.key} value={r.key}>
                {r.name} · {r.hint}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span className="sr-only">Your post</span>
        <textarea name="body" required maxLength={5000} placeholder="Write it the way you'd say it to a friend." rows={4} />
      </label>
      <div className="row-between">
        <div className="row" style={{ gap: 16 }}>
          <label className="check" style={{ padding: 0 }}>
            <input type="checkbox" name="anonymous" />
            <span>Post without my name</span>
          </label>
          <label className="small file-pick" style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, cursor: "pointer" }}>
            <span style={{ textDecoration: "underline" }}>{fileName ? `Photo: ${fileName}` : "Add a photo"}</span>
            <input type="file" name="photo" accept="image/*" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
          </label>
        </div>
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Sharing…" : "Share with the Table"}
        </button>
      </div>
      <p aria-live="polite" className="small" style={{ margin: 0 }}>
        {state.ok ? "Shared. Thank you for being real with us." : state.error ?? ""}
      </p>
    </form>
  );
}
