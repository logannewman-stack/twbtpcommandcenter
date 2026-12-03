"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { PERSONAS } from "@/lib/preview";

/**
 * Shown on every page while the Lounge is a preview: what this is, and who you are seeing it as.
 * Each name opens the same page as that woman (or as Leah), so the views can be compared.
 */
export function PreviewBar({ current, day }: { current: string; day: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = `${pathname}${search ? `?${search}` : ""}`;
  return (
    <section className="preview-bar" aria-label="About this preview">
      <p className="preview-bar__note">
        <span className="preview-bar__tag">Preview</span>
        <span>
          Twenty sample women, shown as {day}. Nothing you add is kept, and no email is sent.
        </span>
      </p>
      <nav className="preview-bar__who" aria-label="See the Lounge as">
        <span className="preview-bar__k" aria-hidden="true">
          See it as
        </span>
        {PERSONAS.map((p) => (
          <a
            key={p.key}
            href={`/lounge/preview/${p.key}?to=${encodeURIComponent(here)}`}
            aria-current={p.key === current ? "true" : undefined}
            title={p.what}
          >
            {p.name}
            <span className="sr-only">, {p.what}</span>
          </a>
        ))}
      </nav>
    </section>
  );
}
