"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { addRoomItem, addToRooms, editRoomItem, removeRoomItem, replyInRoom, setRoomItemDone, startRoomUpload, type RoomState } from "@/app/actions/room";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";
import { sendFile } from "@/lib/send-file";

type Sent = { path: string; name: string };
type Sending = { name: string; pct: number; error?: string };

/**
 * A file picker (and, on a computer, a place to drop files) that sends each file straight to
 * storage before the form is sent, then fills in the hidden fields the action reads. Large files
 * never pass through the Lounge's own server.
 */
function RoomFile({
  memberId,
  shared = false,
  multiple = false,
  onBusy,
  resetKey,
}: {
  memberId?: string;
  shared?: boolean;
  multiple?: boolean;
  onBusy: (busy: boolean) => void;
  resetKey: number;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState<Sent[]>([]);
  const [sending, setSending] = useState<Sending[]>([]);
  const [over, setOver] = useState(false);
  const busy = sending.some((x) => !x.error);

  useEffect(() => {
    setSent([]);
    setSending([]);
    if (input.current) input.current.value = "";
  }, [resetKey]);

  async function upload(list: File[]) {
    const files = multiple ? list : list.slice(0, 1);
    if (!files.length) return;
    if (!multiple) setSent([]);
    setSending(files.map((f) => ({ name: f.name, pct: 0 })));
    onBusy(true);
    const set = (name: string, patch: Partial<Sending>) => setSending((cur) => cur.map((x) => (x.name === name ? { ...x, ...patch } : x)));
    for (const f of files) {
      try {
        const ready = await startRoomUpload({ memberId, shared, name: f.name, size: f.size });
        if (!ready.ok) throw new Error(ready.error);
        await sendFile(ready.target.url, ready.target.headers, f, (pct) => set(f.name, { pct }));
        setSent((cur) => [...cur, { path: ready.path, name: f.name }]);
        setSending((cur) => cur.filter((x) => x.name !== f.name));
      } catch (e) {
        set(f.name, { error: (e as Error).message });
      }
    }
    onBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div
      className={`room-file${over ? " is-over" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!busy) void upload(Array.from(e.dataTransfer.files));
      }}
    >
      {sent.map((f) => (
        <span key={f.path}>
          <input type="hidden" name="file_path" value={f.path} />
          <input type="hidden" name="file_name" value={f.name} />
        </span>
      ))}
      <div className="room-file-row">
        <label htmlFor={id} className={`btn btn--small${busy ? " is-busy" : ""}`} aria-disabled={busy}>
          <Icon name="upload" />
          {busy ? "Uploading…" : multiple ? (sent.length ? "Add more files" : "Add files") : sent.length ? "Choose another file" : "Add a file"}
        </label>
        <span className="meta small room-file-hint">{multiple ? "PDFs, Word, Excel, slides, pictures, audio or video. Or drop them here." : "Or drop it here."}</span>
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        className="sr-only"
        multiple={multiple}
        disabled={busy}
        onChange={(e) => {
          const list = Array.from(e.currentTarget.files ?? []);
          if (list.length) void upload(list);
        }}
      />
      {(sent.length > 0 || sending.length > 0) && (
        <ul className="room-file-list" aria-live="polite">
          {sent.map((f) => (
            <li key={f.path}>
              <Icon name="file" />
              <span className="room-file-name">{f.name}</span>
              <button type="button" className="link-button" onClick={() => setSent((cur) => cur.filter((x) => x !== f))}>
                Remove
              </button>
            </li>
          ))}
          {sending.map((f) => (
            <li key={f.name} className={f.error ? "is-error" : ""}>
              <Icon name="upload" />
              <span className="room-file-name">{f.name}</span>
              {f.error ? (
                <span className="small" role="alert">
                  {f.error}{" "}
                  <button type="button" className="link-button" onClick={() => setSending((cur) => cur.filter((x) => x !== f))}>
                    Dismiss
                  </button>
                </span>
              ) : (
                <span className="meta small">{f.pct}%</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Choice = { id: string; name: string; lounge: boolean; invited: boolean };

/** Leah's list of rooms to put something in: tick a few, or everyone in the Lounge at once. */
function ChooseRooms({ choices }: { choices: Choice[] }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const lounge = choices.filter((c) => c.lounge);
  const others = choices.filter((c) => !c.lounge);
  const toggle = (id: string, on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const group = (label: string, list: Choice[]) =>
    list.length > 0 && (
      <div className="room-choose-group">
        <p className="label" style={{ margin: "6px 0 0" }}>
          {label}
        </p>
        {list.map((c) => (
          <label key={c.id} className="check">
            <input type="checkbox" name="member_ids" value={c.id} checked={picked.has(c.id)} onChange={(e) => toggle(c.id, e.currentTarget.checked)} />
            <span>
              {c.name}
              {c.invited && <span className="meta small"> · not in yet</span>}
            </span>
          </label>
        ))}
      </div>
    );
  return (
    <fieldset className="room-choose">
      <legend className="field-label">Who gets it</legend>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {lounge.length > 0 && (
          <button type="button" className="btn btn--small" onClick={() => setPicked(new Set(lounge.map((c) => c.id)))}>
            Everyone in the Lounge
          </button>
        )}
        <button type="button" className="btn btn--small" onClick={() => setPicked(new Set(choices.map((c) => c.id)))}>
          Everyone
        </button>
        <button type="button" className="btn btn--small btn--quiet" onClick={() => setPicked(new Set())}>
          Clear
        </button>
        <span className="meta small" aria-live="polite">
          {picked.size === 0 ? "Nobody chosen yet" : picked.size === 1 ? "1 chosen" : `${picked.size} chosen`}
        </span>
      </div>
      {group("The Owners' Lounge", lounge)}
      {group("Coaching and courses", others)}
    </fieldset>
  );
}

/**
 * Add something to a room. Leah sees a few more choices: something to work on, and the email.
 * With `choose`, Leah puts the same thing in several rooms at once.
 */
export function RoomComposer({
  memberId,
  herName,
  leah,
  herInvited,
  choose,
}: {
  memberId?: string;
  herName: string;
  leah: boolean;
  herInvited?: boolean;
  choose?: Choice[];
}) {
  const several = !!choose;
  const [state, action, pending] = useActionState<RoomState, FormData>(several ? addToRooms : addRoomItem, {});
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

  const label = several ? "Share with several women" : leah ? `Add to ${herName}'s room` : "Add to your room";
  if (!open) {
    return (
      <button type="button" className={`btn ${several ? "" : "btn--primary"}`} onClick={() => setOpen(true)}>
        <Icon name={several ? "people" : "plus"} />
        {label}
      </button>
    );
  }
  return (
    <form ref={ref} action={action} className="room-composer card" aria-label={label}>
      {memberId && <input type="hidden" name="member_id" value={memberId} />}
      {several && <ChooseRooms choices={choose!} />}
      <label className="field">
        <span>Title</span>
        <input
          name="title"
          maxLength={160}
          placeholder={leah ? "Your 90 day plan, a worksheet, a question to sit with…" : "What this is"}
          autoFocus={!several}
        />
      </label>
      <label className="field">
        <span>{leah ? "Your note" : "Your words"}</span>
        <small>{leah ? (several ? "Anything you'd like them to read, do or think about. Optional." : "Anything you'd like her to read, do or think about. Optional.") : "Optional."}</small>
        <textarea name="body" rows={4} maxLength={8000} />
      </label>
      <label className="field">
        <span>A link</span>
        <small>A Google Doc, a Canva, a YouTube, Vimeo or Loom video. Optional.</small>
        <input name="link" type="url" inputMode="url" maxLength={1000} placeholder="https://" />
      </label>
      <RoomFile memberId={memberId} shared={several} multiple onBusy={setBusy} resetKey={resetKey} />
      {leah && (
        <>
          <label className="check">
            <input type="checkbox" name="is_task" />
            <span>
              {several
                ? "Something for them to work on. It sits at the top of each room with a Done box, and you'll see who has ticked it."
                : "Something for her to work on. It sits at the top of her room with a Done box until she ticks it."}
            </span>
          </label>
          <label className="check">
            <input type="checkbox" name="notify" defaultChecked />
            <span>
              {several
                ? "Email each of them that it's there. Just the title goes in the email; anyone who hasn't come in yet simply finds it when she does."
                : herInvited
                  ? `Email ${herName} that it's there. She hasn't come in yet, so she'll simply find it when she does.`
                  : `Email ${herName} that it's there. Just the title goes in the email.`}
            </span>
          </label>
        </>
      )}
      <div className="row-between">
        <span className="meta small" role={state.error ? "alert" : undefined}>
          {state.error ??
            (several ? "Each woman gets her own copy. Only she and you can see it." : leah ? `Only you and ${herName} can see this.` : "Only you and Leah can see this.")}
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
