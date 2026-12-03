"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; text: string; leaving?: boolean };

/** Show a short, kind confirmation at the bottom of the screen. */
export function toast(text: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("lounge-toast", { detail: text }));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    let next = 1;
    const onToast = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      const id = next++;
      setItems((list) => [...list.slice(-2), { id, text }]);
      window.setTimeout(() => setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t))), 3200);
      window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3500);
    };
    window.addEventListener("lounge-toast", onToast);
    return () => window.removeEventListener("lounge-toast", onToast);
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="toast" data-leaving={t.leaving ? "true" : undefined}>
          <span className="tick" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
          {t.text}
        </div>
      ))}
    </div>
  );
}
