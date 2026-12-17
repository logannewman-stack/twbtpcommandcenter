// Thin line icons in the current text color. Decorative: hidden from screen readers.
const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export type IconName =
  | "home"
  | "library"
  | "blueprint"
  | "table"
  | "wall"
  | "book"
  | "meet"
  | "me"
  | "desk"
  | "more"
  | "calendar"
  | "close"
  | "arrow"
  | "check"
  | "heart"
  | "clock"
  | "video"
  | "download"
  | "open"
  | "spark"
  | "moon"
  | "mail"
  | "lock"
  | "letter"
  | "play"
  | "plus"
  | "year"
  | "progress"
  | "course"
  | "upload"
  | "eye"
  | "chevron"
  | "file"
  | "people"
  | "room";

const PATHS: Record<IconName, React.ReactNode> = {
  home: <path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z" />,
  room: (
    <>
      <path d="M6.5 21V4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21" />
      <path d="M4 21h16" />
      <circle cx="14.6" cy="12.4" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  library: (
    <>
      <path d="M5 4.5h4v15H5zM10 4.5h4v15h-4z" />
      <path d="m15.2 5.2 3.8-1 3.4 14.3-3.8 1z" />
    </>
  ),
  blueprint: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m14.8 9.2-1.9 4.1-3.7 1.5 1.9-4.1z" />
    </>
  ),
  table: (
    <>
      <ellipse cx="12" cy="10" rx="8" ry="3.5" />
      <path d="M7 13v6M17 13v6M12 13.5V20" />
    </>
  ),
  wall: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="m3.5 16 4.5-4.5 4 4 3-3 5.5 5.5" />
      <circle cx="15.5" cy="9" r="1.5" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5c-2-1.6-4.6-2-8-1.5v13c3.4-.5 6 0 8 1.5 2-1.5 4.6-2 8-1.5v-13c-3.4-.5-6-.1-8 1.5z" />
      <path d="M12 6.5v13" />
    </>
  ),
  meet: (
    <>
      <circle cx="9" cy="9" r="3.2" />
      <circle cx="16.5" cy="10" r="2.6" />
      <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 14.3c.6-.2 1.3-.3 2-.3 2.2 0 3.8 1.5 4.3 4" />
    </>
  ),
  me: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.8 7-5.8s6.2 2.2 7 5.8" />
    </>
  ),
  desk: (
    <>
      <path d="M4 20h16M6 20V10h12v10" />
      <path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
    </>
  ),
  more: (
    <>
      <circle cx="6" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18" cy="12" r="1.2" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  heart: <path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  video: (
    <>
      <rect x="3.5" y="6.5" width="12" height="11" rx="2" />
      <path d="m15.5 10.5 5-3v9l-5-3" />
    </>
  ),
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  file: (
    <>
      <path d="M6.5 3.5h7l4.5 4.5v12.5h-11.5z" />
      <path d="M13.5 3.5V8H18M9.5 12.5h5M9.5 16h5" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5" />
      <circle cx="16.8" cy="9.5" r="2.5" />
      <path d="M15.6 14.6c2.4-.3 4.4 1.2 4.9 4.4" />
    </>
  ),
  open: <path d="M14 4.5h5.5V10M19.5 4.5 11 13M10 6H5.5A1.5 1.5 0 0 0 4 7.5v11A1.5 1.5 0 0 0 5.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" />,
  spark: <path d="M12 3.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5zM18.5 15.5c.3 1.7.8 2.2 2.5 2.5-1.7.3-2.2.8-2.5 2.5-.3-1.7-.8-2.2-2.5-2.5 1.7-.3 2.2-.8 2.5-2.5z" />,
  moon: <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />,
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  letter: (
    <>
      <path d="M4 8.5 12 4l8 4.5v10a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z" />
      <path d="m4 8.5 8 5.5 8-5.5" />
    </>
  ),
  play: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m10 8.8 5 3.2-5 3.2z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  year: (
    <>
      <path d="M3.5 17.5a8.5 8.5 0 0 1 17 0" />
      <path d="M3 20.5h18" />
      <circle cx="15.6" cy="10.6" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  course: (
    <>
      <rect x="3.5" y="5" width="17" height="12" rx="2.5" />
      <path d="m10.5 8.6 4 2.4-4 2.4z" />
      <path d="M8 20.5h8" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9" />
      <path d="M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15" />
    </>
  ),
  progress: (
    <>
      <path d="M4 20.5h16" />
      <path d="M6.5 17v-4M11 17V8.5M15.5 17v-6M20 17V5" />
    </>
  ),
};

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className} {...base}>
      {PATHS[name]}
    </svg>
  );
}

/** A compass rose, drawn in hairlines: the Lounge's quiet ornament. */
export function CompassRose({ className = "ornament" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" className={className} fill="none" stroke="currentColor" strokeWidth="1">
      <circle cx="100" cy="100" r="92" />
      <circle cx="100" cy="100" r="74" />
      <circle cx="100" cy="100" r="20" />
      {Array.from({ length: 36 }, (_, i) => {
        const a = (i * Math.PI * 2) / 36;
        const r1 = i % 9 === 0 ? 62 : 70;
        return <line key={i} x1={100 + Math.cos(a) * r1} y1={100 + Math.sin(a) * r1} x2={100 + Math.cos(a) * 74} y2={100 + Math.sin(a) * 74} />;
      })}
      <path d="M100 8 112 88 192 100 112 112 100 192 88 112 8 100 88 88z" />
      <path d="M100 40 106 94 160 100 106 106 100 160 94 106 40 100 94 94z" />
    </svg>
  );
}
