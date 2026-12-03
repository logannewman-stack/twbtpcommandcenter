// Thin line icons in navy (or the current text color). Decorative: hidden from screen readers.
const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function Icon({ name }: { name: "home" | "library" | "blueprint" | "table" | "more" | "calendar" | "close" }) {
  const paths: Record<string, React.ReactNode> = {
    home: <path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z" />,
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
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...base}>
      {paths[name]}
    </svg>
  );
}
