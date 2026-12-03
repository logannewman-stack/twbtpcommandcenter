"use client";

import { useId, useState } from "react";

type Links = { google: string; apple: string; outlook: string; office365: string; raw: string };

/** "Add the year to my calendar": subscribe once, and changes Leah makes show up on their own. */
export function CalendarButton({ links, label = "Add the year to my calendar", variant = "secondary" }: { links: Links; label?: string; variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const id = useId();
  return (
    <div className="stack-sm" style={{ gap: 10 }}>
      <button type="button" className={`btn${variant === "primary" ? " btn--primary" : ""}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      {open && (
        <div id={id} className="stack-sm" style={{ gap: 8 }}>
          <div className="row">
            <a className="btn btn--small" href={links.google} target="_blank" rel="noopener noreferrer">
              Google Calendar
            </a>
            <a className="btn btn--small" href={links.apple}>
              Apple Calendar
            </a>
            <a className="btn btn--small" href={links.outlook} target="_blank" rel="noopener noreferrer">
              Outlook
            </a>
            <a className="btn btn--small" href={links.office365} target="_blank" rel="noopener noreferrer">
              Outlook for work
            </a>
          </div>
          <p className="small" style={{ margin: 0 }}>
            It stays up to date by itself. Another calendar app?{" "}
            <button
              type="button"
              className="btn btn--quiet btn--small"
              style={{ minHeight: 44, textDecoration: "underline" }}
              onClick={async () => {
                await navigator.clipboard.writeText(links.raw);
                setCopied(true);
              }}
            >
              {copied ? "Link copied" : "Copy the calendar link"}
            </button>
          </p>
        </div>
      )}
    </div>
  );
}
