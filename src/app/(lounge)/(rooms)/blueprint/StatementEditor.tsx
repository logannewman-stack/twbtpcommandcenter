"use client";

import { useState, useTransition } from "react";
import { saveStatement } from "@/app/actions/member";

export function StatementEditor({ statement, readOnly }: { statement: string; readOnly?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(statement);
  const [pending, start] = useTransition();
  if (editing) {
    return (
      <form
        className="stack-sm"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            await saveStatement(value);
            setEditing(false);
          });
        }}
      >
        <label className="field">
          <span className="sr-only">My Becoming Statement</span>
          <textarea value={value} onChange={(e) => setValue(e.target.value)} maxLength={600} rows={3} />
        </label>
        <div className="row">
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save my statement"}
          </button>
          <button className="btn" type="button" onClick={() => (setValue(statement), setEditing(false))}>
            Never mind
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="stack-sm">
      {statement ? (
        <p className="quote" style={{ fontSize: 26 }}>
          {statement}
        </p>
      ) : (
        <p className="quote">I am becoming a woman who…</p>
      )}
      {!readOnly && (
        <div>
          <button className="btn btn--small" type="button" onClick={() => setEditing(true)}>
            {statement ? "Edit my statement" : "Write my statement"}
          </button>
        </div>
      )}
    </div>
  );
}
