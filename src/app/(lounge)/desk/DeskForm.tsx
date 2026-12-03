"use client";

import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import type { DeskState } from "@/app/actions/desk";
import { toast } from "@/components/Toaster";

/**
 * A form for Leah's Desk. Submits without React's automatic reset, so nothing she typed is lost
 * when we ask her to fix something. Clears itself after a successful save when `clearOnSave` is set.
 */
export function DeskForm({
  action,
  submit,
  children,
  clearOnSave = false,
  className = "stack-sm",
  confirmText,
}: {
  action: (prev: DeskState, form: FormData) => Promise<DeskState>;
  submit: string;
  children: ReactNode;
  clearOnSave?: boolean;
  className?: string;
  confirmText?: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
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
