"use client";

import { useMemo, useState } from "react";

const TONES = [
  { key: "navy", label: "Navy" },
  { key: "cream", label: "Cream" },
  { key: "blush", label: "Blush" },
  { key: "gold", label: "Gold" },
] as const;

/** The four cover colors, as swatches. */
export function ToneChoice({ initial }: { initial: string }) {
  const [tone, setTone] = useState(initial);
  return (
    <fieldset className="tone-choice">
      <legend className="field-label">Cover color</legend>
      <div className="row" style={{ gap: 10 }}>
        {TONES.map((t) => (
          <label key={t.key} className={`tone-swatch cover--${t.key}${tone === t.key ? " is-on" : ""}`}>
            <input type="radio" className="sr-only" name="cover_tone" value={t.key} checked={tone === t.key} onChange={() => setTone(t.key)} />
            <span>{t.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export type PickPerson = { id: string; name: string; email: string; kind: string };

/** A searchable list of people to add to a course. */
export function PeoplePicker({ people }: { people: PickPerson[] }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? people.filter((p) => `${p.name} ${p.email} ${p.kind}`.toLowerCase().includes(s)) : people;
  }, [q, people]);
  if (!people.length) {
    return <p className="small" style={{ margin: 0 }}>Everyone you&apos;ve added already has this course. Add new people from People and invitations.</p>;
  }
  const count = [...picked].filter((id) => people.some((p) => p.id === id)).length;
  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div className="stack-sm">
      <label className="field">
        <span>Find someone</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name or email" />
      </label>
      <div className="picker" role="group" aria-label="People">
        {shown.map((p) => (
          <label key={p.id} className="check picker-row">
            <input type="checkbox" name="member_ids" value={p.id} checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
            <span className="picker-who">
              <strong>{p.name}</strong>
              <span className="small">{p.email}</span>
            </span>
            <span className="tag">{p.kind}</span>
          </label>
        ))}
        {shown.length === 0 && (
          <p className="small" style={{ margin: 0, padding: "10px 0" }}>
            Nobody by that name yet.
          </p>
        )}
      </div>
      {/* Hidden copies keep anyone picked before a search narrowed the list. */}
      {[...picked]
        .filter((id) => people.some((p) => p.id === id) && !shown.some((p) => p.id === id))
        .map((id) => (
          <input key={id} type="hidden" name="member_ids" value={id} />
        ))}
      <p className="small" style={{ margin: 0 }} aria-live="polite">
        {count === 0 ? "Nobody chosen yet." : count === 1 ? "1 person chosen." : `${count} people chosen.`}
      </p>
    </div>
  );
}
