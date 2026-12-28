"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { DeskState } from "@/app/actions/desk";
import { toast } from "@/components/Toaster";

/** The words of a form's fields as they are kept: one kind of line break, no spaces around them. */
const kept = (v: unknown) => String(v ?? "").replace(/\r\n?/g, "\n").trim();

/**
 * A form for Leah's Desk. Submits without React's automatic reset, so nothing she typed is lost
 * when we ask her to fix something. Clears itself after a successful save when `clearOnSave` is set.
 *
 * Give it `saved` (field name to saved words) when something other than this form can change what is
 * saved. If that happens the fields are filled in again, so a later save here can't put old words
 * back. Her own save changes nothing on the page: she keeps her place, and the line that says so.
 */
export function DeskForm({
  action,
  submit,
  children,
  clearOnSave = false,
  className = "stack-sm",
  confirmText,
  saved,
}: {
  action: (prev: DeskState, form: FormData) => Promise<DeskState>;
  submit: string;
  children: ReactNode;
  clearOnSave?: boolean;
  className?: string;
  confirmText?: string;
  saved?: Record<string, string>;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const words = saved ? JSON.stringify(saved) : null;
  const shown = useRef(words);
  const sent = useRef<FormData | null>(null);
  useEffect(() => {
    if (words === null || words === shown.current) return;
    shown.current = words;
    const now = Object.entries(JSON.parse(words) as Record<string, string>);
    const mine = sent.current;
    sent.current = null;
    if (mine && now.every(([name, value]) => kept(mine.get(name)) === kept(value))) return;
    for (const [name, value] of now) {
      const field = ref.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
    }
  }, [words]);
  const [state, dispatch, pending] = useActionState<DeskState, FormData>(async (prev, form) => {
    const result = await action(prev, form);
    if (result.ok && clearOnSave) ref.current?.reset();
    if (result.ok) toast(result.message ?? "Saved.");
    return result;
  }, {});
  const [, start] = useTransition();
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !confirm(confirmText)) return;
        const data = new FormData(e.currentTarget);
        sent.current = data;
        start(() => dispatch(data));
      }}
    >
      {children}
      <div className="row">
        <button className="btn btn--primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : submit}
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}

function Status({ state }: { state: DeskState }) {
  if (state.error)
    return (
      <span className="small" role="alert" style={{ color: "#8A3B3B" }}>
        {state.error}
      </span>
    );
  if (state.message)
    return (
      <span className="small" role="status">
        {state.message}
      </span>
    );
  return null;
}

/** A single button that runs an action, with an optional check first. */
export function DeskButton({
  run,
  label,
  confirmText,
  className = "btn btn--small",
}: {
  run: () => Promise<DeskState>;
  label: string;
  confirmText?: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<DeskState>({});
  return (
    <span className="row" style={{ gap: 10 }}>
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirmText && !confirm(confirmText)) return;
          start(async () => setState(await run()));
        }}
      >
        {pending ? "One moment…" : label}
      </button>
      <Status state={state} />
    </span>
  );
}

/** A form whose fields depend on which month is chosen (session details, monthly note). */
export function MonthPicker({
  months,
  initial,
  name = "month",
  render,
}: {
  months: { month: number; label: string }[];
  initial: number;
  name?: string;
  render: (month: number) => ReactNode;
}) {
  const [month, setMonth] = useState(initial);
  return (
    <>
      <label className="field">
        <span>Month</span>
        <select name={name} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {months.map((m) => (
            <option key={m.month} value={m.month}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <div key={month} className="stack-sm">
        {render(month)}
      </div>
    </>
  );
}
