"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { invitePeople, joinLinkFor, type InviteState } from "@/app/actions/people";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";

type CourseOption = { id: string; title: string; status: string };

/** Add several people at once: who they are, what they get, and whether to email them now. */
export function InviteForm({ courses, preselect, levels }: { courses: CourseOption[]; preselect: string[]; levels: { key: string; label: string }[] }) {
  const ref = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<"client" | "member">("client");
  const [state, dispatch, pending] = useActionState<InviteState, FormData>(async (prev, form) => {
    const r = await invitePeople(prev, form);
    if (r.ok) {
      toast(r.message ?? "Done.");
      const box = ref.current?.elements.namedItem("people") as HTMLTextAreaElement | null;
      if (box) box.value = r.problems?.join("\n") ?? "";
    }
    return r;
  }, {});
  const [, start] = useTransition();
  return (
    <form
      ref={ref}
      className="stack-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(() => dispatch(data));
      }}
    >
      <label className="field">
        <span>Who? One person per line</span>
        <textarea
          name="people"
          rows={6}
          required
          placeholder={"Kelly Hart, kelly@theirpractice.com\nDr. Ana Ruiz <ana@example.org>\nsam@example.org"}
        />
        <small>Name, then email. You can also paste straight from a spreadsheet.</small>
      </label>

      <fieldset className="kind-choice">
        <legend className="field-label">What are they joining?</legend>
        <label className={`kind-option${kind === "client" ? " is-on" : ""}`}>
          <input type="radio" name="kind" value="client" checked={kind === "client"} onChange={() => setKind("client")} />
          <span>
            <strong>Courses only</strong>
            <span className="small">Course clients see just their courses, nothing of the Lounge.</span>
          </span>
        </label>
        <label className={`kind-option${kind === "member" ? " is-on" : ""}`}>
          <input type="radio" name="kind" value="member" checked={kind === "member"} onChange={() => setKind("member")} />
          <span>
            <strong>The Owners&rsquo; Lounge</strong>
            <span className="small">The full year, plus any courses you choose.</span>
          </span>
        </label>
      </fieldset>

      {kind === "member" && (
        <label className="field">
          <span>Their level</span>
          <select name="level" defaultValue="becoming">
            {levels.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <fieldset className="tone-choice">
        <legend className="field-label">{kind === "client" ? "Which courses?" : "Any courses too? (optional)"}</legend>
        {courses.length ? (
          <div>
            {courses.map((c) => (
              <label key={c.id} className="check" style={{ padding: "6px 0" }}>
                <input type="checkbox" name="course_ids" value={c.id} defaultChecked={preselect.includes(c.id)} />
                <span>
                  {c.title}
                  {c.status === "draft" && <span className="meta small"> · draft</span>}
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="small" style={{ margin: 0 }}>
            No courses yet. Make one under Courses first.
          </p>
        )}
      </fieldset>

      <label className="check">
        <input type="checkbox" name="send" defaultChecked />
        <span>Email their invitations now: their username and a link to choose a password</span>
      </label>

      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          <Icon name="mail" />
          {pending ? "Adding…" : "Add them"}
        </button>
        {state.error && (
          <span className="small" role="alert" style={{ color: "#8A3B3B" }}>
            {state.error}
          </span>
        )}
        {state.message && (
          <span className="small" role="status">
            {state.message}
          </span>
        )}
      </div>
      {state.problems && (
        <p className="notice" role="alert" style={{ margin: 0 }}>
          {state.problems.length === 1 ? "One line had" : `${state.problems.length} lines had`} no email, so we left {state.problems.length === 1 ? "it" : "them"} in
          the box for you to fix.
        </p>
      )}
    </form>
  );
}

/** Makes a join link without sending email, and copies it, for Leah to send herself. */
export function CopyJoinLink({ memberId, name }: { memberId: string; name: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="copy-link">
      <button
        type="button"
        className="btn btn--small btn--quiet"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await joinLinkFor(memberId);
            if (!r.ok || !r.link) return toast(r.error ?? "That didn't work. Please try again.");
            setLink(r.link);
            try {
              await navigator.clipboard.writeText(r.link);
              toast(`Copied ${name}'s join link. It works for 14 days.`);
            } catch {
              toast("Here's the link. Copy it from the box.");
            }
          })
        }
      >
        <Icon name="open" />
        {pending ? "One moment…" : "Copy join link"}
      </button>
      {link && (
        <input
          className="copy-link-box input-readonly"
          type="text"
          readOnly
          value={link}
          aria-label={`${name}'s join link`}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </span>
  );
}
