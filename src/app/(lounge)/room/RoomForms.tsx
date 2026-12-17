"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { addRoomItem, editRoomItem, removeRoomItem, replyInRoom, setRoomItemDone, startRoomUpload, type RoomState } from "@/app/actions/room";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";
import { sendFile } from "@/lib/send-file";

/**
 * A file picker that sends the file straight to storage before the form is sent, then fills in
 * the hidden fields the action reads. Large files never pass through the Lounge's own server.
 */
function RoomFile({ memberId, onBusy, resetKey }: { memberId?: string; onBusy: (busy: boolean) => void; resetKey: number }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ path: string; name: string } | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFile(null);
    setPct(null);
    setError(null);
    if (input.current) input.current.value = "";
  }, [resetKey]);

  async function upload(f: File) {
    setError(null);
    setFile(null);
    setPct(0);
    onBusy(true);
    try {
      const ready = await startRoomUpload({ memberId, name: f.name, size: f.size });
      if (!ready.ok) throw new Error(ready.error);
      await sendFile(ready.target.url, ready.target.headers, f, setPct);
      setFile({ path: ready.path, name: f.name });
    } catch (e) {
      setError((e as Error).message);
      if (input.current) input.current.value = "";
    } finally {
      setPct(null);
      onBusy(false);
    }
  }

  return (
    <div className="room-file">
      <input type="hidden" name="file_path" value={file?.path ?? ""} />
      <input type="hidden" name="file_name" value={file?.name ?? ""} />
      <label htmlFor={id} className={`btn btn--small${pct !== null ? " is-busy" : ""}`} aria-disabled={pct !== null}>
        <Icon name="upload" />
        {pct !== null ? `Uploading ${pct}%` : file ? "Choose another file" : "Add a file"}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        className="sr-only"
        disabled={pct !== null}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) void upload(f);
        }}
      />
      {file && (
        <span className="small room-file-name">
          <Icon name="file" /> {file.name}{" "}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setFile(null);
              if (input.current) input.current.value = "";
            }}
          >
            Remove
          </button>
        </span>
      )}
      {error && (
        <span className="small" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Add something to a room. Leah sees a few more choices: something to work on, and the email. */
export function RoomComposer({ memberId, herName, leah, herInvited }: { memberId?: string; herName: string; leah: boolean; herInvited?: boolean }) {
  const [state, action, pending] = useActionState<RoomState, FormData>(addRoomItem, {});
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setResetKey((k) => k + 1);
      setOpen(false);
      toast(state.message ?? "Added.");
    }
  }, [state]);

  if (!open) {
    return (
      <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>
        <Icon name="plus" />
        {leah ? `Add to ${herName}'s room` : "Add to your room"}
      </button>
    );
  }
  return (
    <form ref={ref} action={action} className="room-composer card" aria-label={leah ? `Add to ${herName}'s room` : "Add to your room"}>
      {memberId && <input type="hidden" name="member_id" value={memberId} />}
      <label className="field">
        <span>Title</span>
        <input name="title" maxLength={160} placeholder={leah ? "Your 90 day plan, a worksheet, a question to sit with…" : "What this is"} autoFocus />
      </label>
      <label className="field">
        <span>{leah ? "Your note" : "Your words"}</span>
        <small>{leah ? "Anything you'd like her to read, do or think about. Optional." : "Optional."}</small>
        <textarea name="body" rows={4} maxLength={8000} />
      </label>
      <label className="field">
        <span>A link</span>
        <small>A Google Doc, a Canva, a YouTube, Vimeo or Loom video. Optional.</small>
        <input name="link" type="url" inputMode="url" maxLength={1000} placeholder="https://" />
      </label>
      <RoomFile memberId={memberId} onBusy={setBusy} resetKey={resetKey} />
      {leah && (
        <>
          <label className="check">
            <input type="checkbox" name="is_task" />
            <span>Something for her to work on. It sits at the top of her room with a Done box until she ticks it.</span>
          </label>
          <label className="check">
            <input type="checkbox" name="notify" defaultChecked />
            <span>
              {herInvited
                ? `Email ${herName} that it's there. She hasn't come in yet, so she'll simply find it when she does.`
                : `Email ${herName} that it's there. Just the title goes in the email.`}
            </span>
          </label>
        </>
      )}
      <div className="row-between">
        <span className="meta small" role={state.error ? "alert" : undefined}>
          {state.error ?? (leah ? `Only you and ${herName} can see this.` : "Only you and Leah can see this.")}
        </span>
        <span className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn--quiet" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn btn--primary" type="submit" disabled={pending || busy}>
            {pending ? "Adding…" : busy ? "Uploading…" : "Add"}
          </button>
        </span>
      </div>
    </form>
  );
}

/** An answer on one thing: words, a file, or both. */
export function ReplyForm({ itemId, memberId, to }: { itemId: string; memberId?: string; to: string }) {
  const [state, action, pending] = useActionState<RoomState, FormData>(replyInRoom, {});
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setResetKey((k) => k + 1);
      setOpen(false);
      toast(state.message ?? "Sent.");
    }
  }, [state]);
  if (!open) {
    return (
      <button type="button" className="btn btn--small btn--quiet" onClick={() => setOpen(true)}>
        <Icon name="letter" />
        Answer
      </button>
    );
  }
  return (
    <form ref={ref} action={action} className="room-reply-form">
      <input type="hidden" name="item_id" value={itemId} />
      <label className="sr-only" htmlFor={id}>
        Your answer to {to}
      </label>
      <textarea
        id={id}
        name="body"
        rows={3}
        maxLength={8000}
        autoFocus
        placeholder={`Write to ${to}…`}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      <RoomFile memberId={memberId} onBusy={setBusy} resetKey={resetKey} />
      <div className="row-between">
        <span className="meta small" role={state.error ? "alert" : undefined}>
          {state.error ?? ""}
        </span>
        <span className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn--quiet btn--small" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn btn--primary btn--small" type="submit" disabled={pending || busy}>
            {pending ? "Sending…" : busy ? "Uploading…" : "Send"}
          </button>
        </span>
      </div>
    </form>
  );
}

/** The Done box on something to work on. */
export function DoneBox({ itemId, done, title, disabled }: { itemId: string; done: boolean; title: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [checked, setChecked] = useState(done);
  useEffect(() => setChecked(done), [done]);
  return (
    <label className="check room-done">
      <input
        type="checkbox"
        checked={checked}
        disabled={pending || disabled}
        aria-label={`${title}: done`}
        onChange={(e) => {
          const next = e.currentTarget.checked;
          setChecked(next);
          start(async () => {
            const res = await setRoomItemDone(itemId, next);
            if (res.error) {
              setChecked(!next);
              toast(res.error);
            } else {
              toast(res.message ?? "Saved.");
              router.refresh();
            }
          });
        }}
      />
      <span>{checked ? "Done" : "Done?"}</span>
    </label>
  );
}

/** Change the words on something, and (Leah) whether it's something to work on. */
export function EditItem({ item, leah }: { item: { id: string; title: string; body: string; link: string | null; is_task: boolean }; leah: boolean }) {
  const [state, action, pending] = useActionState<RoomState, FormData>(editRoomItem, {});
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (state.ok) {
      setOpen(false);
      toast(state.message ?? "Saved.");
    }
  }, [state]);
  if (!open) {
    return (
      <button type="button" className="btn btn--small btn--quiet" onClick={() => setOpen(true)}>
        Change
      </button>
    );
  }
  return (
    <form action={action} className="room-composer room-edit">
      <input type="hidden" name="item_id" value={item.id} />
      <label className="field">
        <span>Title</span>
        <input name="title" maxLength={160} required defaultValue={item.title} />
      </label>
      <label className="field">
        <span>Note</span>
        <textarea name="body" rows={4} maxLength={8000} defaultValue={item.body} />
      </label>
      <label className="field">
        <span>A link</span>
        <input name="link" type="url" inputMode="url" maxLength={1000} defaultValue={item.link ?? ""} placeholder="https://" />
      </label>
      {leah && (
        <label className="check">
          <input type="checkbox" name="is_task" defaultChecked={item.is_task} />
          <span>Something for her to work on</span>
        </label>
      )}
      <div className="row-between">
        <span className="meta small" role={state.error ? "alert" : undefined}>
          {state.error ?? ""}
        </span>
        <span className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn--quiet btn--small" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn btn--primary btn--small" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </button>
        </span>
      </div>
    </form>
  );
}

/** Take something out, after a second click. */
export function RemoveItem({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--small btn--quiet"
      disabled={pending}
      onClick={() => {
        if (!sure) return setSure(true);
        start(async () => {
          const res = await removeRoomItem(itemId);
          toast(res.error ?? res.message ?? "Taken out.");
          setSure(false);
          if (!res.error) router.refresh();
        });
      }}
      onBlur={() => setSure(false)}
    >
      {pending ? "Taking out…" : sure ? "Yes, take it out" : "Take out"}
    </button>
  );
}
