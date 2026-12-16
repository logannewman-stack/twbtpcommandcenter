"use client";

import { useId, useState, type ReactNode } from "react";

/** A password box with Show and Hide. The button sits outside the label, so the field's name stays just its label. */
export function PasswordInput({
  label,
  hint,
  name = "password",
  autoComplete,
  minLength,
}: {
  label: string;
  hint?: ReactNode;
  name?: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      <span className="pw-field">
        <input
          id={id}
          type={show ? "text" : "password"}
          name={name}
          autoComplete={autoComplete}
          minLength={minLength}
          required
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls={id}>
          {show ? "Hide" : "Show"}
          <span className="sr-only"> password</span>
        </button>
      </span>
    </div>
  );
}
